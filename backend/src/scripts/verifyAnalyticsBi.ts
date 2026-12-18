import assert from 'node:assert/strict';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import mongoose from 'mongoose';
import app from '../app';
import { connectDatabase, disconnectDatabase } from '../config/database';
import {
  Business,
  BusinessStaff,
  Queue,
  QueueEvent,
  RefreshToken,
  ServiceHistory,
  Ticket,
  User,
  syncAllModelIndexes,
} from '../models';
import {
  computePeakHourAnalysis,
  computeRatePct,
  computeStaffRecommendations,
  computeUtilizationPct,
  formatAnalyticsCsv,
  type BusinessAnalyticsDashboardDto,
  type HourlyTrafficPoint,
} from '../services/biAnalytics';

const runBiVerification = async (): Promise<void> => {
  // 1. KPI rate & utilization calculations (including zero-denominator guards)
  assert.equal(computeRatePct(0, 0), 0);
  assert.equal(computeRatePct(15, 100), 15);
  assert.equal(computeRatePct(3, 12), 25);
  assert.equal(computeUtilizationPct(0, 2, 10), 0);
  assert.equal(computeUtilizationPct(7200, 2, 2), 50); // 2 hrs service / 4 staff-hrs = 50%
  console.log('[verify:bi] PASS (1): KPI rates & queue utilization calculations verified.');

  // 2. Peak-hour detection + strict forecast data-sufficiency guard
  const sampleHourly: HourlyTrafficPoint[] = [
    {
      hourNum: 9,
      hour: '09:00',
      arrivals: 20,
      avgArrivalsPerDay: 5,
      served: 18,
      actualWaitMin: 6.5,
      predictedWaitMin: 6.0,
      avgServiceMin: 5.0,
    },
    {
      hourNum: 11,
      hour: '11:00',
      arrivals: 120,
      avgArrivalsPerDay: 30,
      served: 105,
      actualWaitMin: 22.0,
      predictedWaitMin: 19.5,
      avgServiceMin: 6.0,
    },
  ];

  const insufficientPeak = computePeakHourAnalysis({
    hourlyTraffic: sampleHourly,
    heatmapBuckets: [
      { mongoDayOfWeek: 2, hourNum: 11, count: 40, avgWaitSec: 1200 },
      { mongoDayOfWeek: 4, hourNum: 9, count: 10, avgWaitSec: 360 },
    ],
    observedDays: 4, // below MIN_FORECAST_DAYS=7
    observedTickets: 140,
    avgServiceDurationSec: 360,
    activeStaffCount: 2,
  });

  assert.equal(insufficientPeak.peakHours[0].hour, '11:00');
  assert.equal(insufficientPeak.forecast.reliable, false);
  assert.equal(insufficientPeak.forecast.status, 'INSUFFICIENT_DATA');
  assert.equal(insufficientPeak.forecast.hourlyForecast.length, 0);

  const sufficientPeak = computePeakHourAnalysis({
    hourlyTraffic: [
      { ...sampleHourly[0], arrivals: 50, avgArrivalsPerDay: 5 },
      { ...sampleHourly[1], arrivals: 300, avgArrivalsPerDay: 30 },
    ],
    heatmapBuckets: [{ mongoDayOfWeek: 2, hourNum: 11, count: 80, avgWaitSec: 1320 }],
    observedDays: 10,
    observedTickets: 350,
    avgServiceDurationSec: 360,
    activeStaffCount: 2,
    recentWeekHourlyCounts: new Map([
      [9, 35],
      [11, 210],
    ]),
  });

  assert.equal(sufficientPeak.forecast.reliable, true);
  assert.equal(sufficientPeak.forecast.status, 'AVAILABLE');
  assert.equal(sufficientPeak.forecast.hourlyForecast.length, 2);
  assert.ok(sufficientPeak.heatmap.length === 14); // 7 days x 2 active hours
  console.log('[verify:bi] PASS (2): Peak-hour detection, heatmap, and forecast guardrails verified.');

  // 3. Explainable rule-based staff recommendations
  const recommendations = computeStaffRecommendations({
    hourlyTraffic: [
      { ...sampleHourly[0], arrivals: 50, avgArrivalsPerDay: 4 }, // 4 * 360 / 3600 / 2 = 20% util -> optimal
      { ...sampleHourly[1], arrivals: 300, avgArrivalsPerDay: 30 }, // 30 * 360 / 3600 / 2 = 150% util -> needs 4 staff (+2 gap)
    ],
    avgServiceDurationSec: 360, // 6 min
    currentStaffCount: 2,
    forecast: sufficientPeak.forecast,
  });

  assert.equal(recommendations[0].window, '11:00 – 12:00');
  assert.equal(recommendations[0].currentUtilizationPct, 150);
  assert.equal(recommendations[0].recommendedStaff, 4); // ceil(3.0 / 0.8) = 4
  assert.equal(recommendations[0].gap, 2);
  assert.equal(recommendations[0].loadTier, 'SURGE');
  assert.ok(recommendations[0].reason.includes('150% utilization'));
  assert.ok(recommendations[0].reason.includes('+2 staff'));

  assert.equal(recommendations[1].gap, 0);
  assert.equal(recommendations[1].loadTier, 'LOW');
  console.log('[verify:bi] PASS (3): Explainable staff recommendations verified.');

  // 4. CSV export escaping, formula-injection sanitization & zero-PII content
  const fakeDashboard: BusinessAnalyticsDashboardDto = {
    business: { id: 'biz_1', name: 'Harbor Clinic, Wing "B"' },
    filters: {
      queueId: null,
      queueName: '=CMD|calc',
      startDate: '2026-11-18T00:00:00.000Z',
      endDate: '2026-12-18T23:59:59.000Z',
      observedDays: 10,
    },
    queues: [{ id: 'q_1', name: 'General', status: 'OPEN', averageServiceTime: 360 }],
    summary: {
      totalTickets: 350,
      totalServed: 310,
      totalWaitingNow: 4,
      totalCancelled: 20,
      totalNoShow: 15,
      totalSkipped: 5,
      avgWaitingTimeMin: 18.5,
      avgServiceDurationMin: 6.0,
      queueUtilizationPct: 82.4,
      cancellationRatePct: 5.71,
      noShowRatePct: 4.29,
      evaluatedPredictionCount: 280,
      actualAvgWaitMin: 18.5,
      predictedAvgWaitMin: 17.2,
      maeMinutes: 2.3,
      rmseMinutes: 3.1,
      activeStaffCount: 2,
    },
    hourlyTraffic: sampleHourly,
    dailyTraffic: [
      {
        date: '2026-12-18',
        arrivals: 35,
        served: 31,
        cancelled: 2,
        noShow: 1,
        avgWaitMin: 16.2,
      },
    ],
    outcomeBreakdown: [],
    peakHours: sufficientPeak.peakHours,
    heatmap: sufficientPeak.heatmap,
    forecast: sufficientPeak.forecast,
    staffRecommendations: recommendations,
  };

  const csv = formatAnalyticsCsv(fakeDashboard);
  assert.ok(csv.includes('"Harbor Clinic, Wing ""B"""'));
  assert.ok(csv.includes("'=CMD|calc"), 'CSV formula injection must be neutralized');
  assert.ok(csv.includes('STAFF RECOMMENDATIONS'));
  assert.ok(!csv.includes('@example.com'));
  console.log('[verify:bi] PASS (4): CSV RFC-4180 quoting & formula-injection escaping verified.');

  // 5. Express auth guard on business BI dashboard & CSV routes (401 without JWT)
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = (server.address() as AddressInfo).port;
  try {
    const resDash = await fetch(
      `http://127.0.0.1:${port}/api/analytics/businesses/670000000000000000000001/dashboard`
    );
    assert.equal(resDash.status, 401);

    const resCsv = await fetch(
      `http://127.0.0.1:${port}/api/analytics/businesses/670000000000000000000001/export.csv`
    );
    assert.equal(resCsv.status, 401);
    console.log('[verify:bi] PASS (5): Business BI endpoints reject unauthenticated requests (401).');
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }

  // 6. Full MongoDB Atlas E2E BI aggregation, ServiceHistory forecast recording & cross-business guard
  await connectDatabase();
  await syncAllModelIndexes();

  const liveServer = http.createServer(app);
  await new Promise<void>((resolve) => liveServer.listen(0, '127.0.0.1', resolve));
  const livePort = (liveServer.address() as AddressInfo).port;
  const baseUrl = `http://127.0.0.1:${livePort}/api`;

  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const password = 'Password123!';
  const createdUserIds: mongoose.Types.ObjectId[] = [];
  const createdBusinessIds: mongoose.Types.ObjectId[] = [];
  const createdQueueIds: mongoose.Types.ObjectId[] = [];

  const reqJson = async (
    path: string,
    opts: { method?: string; body?: unknown; token?: string } = {}
  ) => {
    const headers: Record<string, string> = {};
    if (opts.body !== undefined) headers['Content-Type'] = 'application/json';
    if (opts.token) headers.Authorization = `Bearer ${opts.token}`;
    const res = await fetch(`${baseUrl}${path}`, {
      method: opts.method ?? 'GET',
      headers,
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    });
    const text = await res.text();
    let json: Record<string, unknown> = {};
    try {
      json = JSON.parse(text) as Record<string, unknown>;
    } catch {
      // CSV responses use text
    }
    return { status: res.status, headers: res.headers, json, text };
  };

  try {
    const reg = async (name: string, email: string, role: string) => {
      const r = await reqJson('/auth/register', {
        method: 'POST',
        body: { name, email, password, role },
      });
      assert.equal(r.status, 201);
      const data = r.json.data as { user: { id: string }; accessToken: string };
      createdUserIds.push(new mongoose.Types.ObjectId(data.user.id));
      return { id: data.user.id, email, token: data.accessToken };
    };

    const adminA = await reg('BI Admin A', `bi-admin-a-${suffix}@queueless.test`, 'ADMIN');
    const adminB = await reg('BI Admin B', `bi-admin-b-${suffix}@queueless.test`, 'ADMIN');
    const staffA = await reg('BI Staff A', `bi-staff-a-${suffix}@queueless.test`, 'STAFF');
    const cust1 = await reg('BI Customer 1', `bi-cust1-${suffix}@queueless.test`, 'CUSTOMER');
    const cust2 = await reg('BI Customer 2', `bi-cust2-${suffix}@queueless.test`, 'CUSTOMER');

    const bizARes = await reqJson('/businesses', {
      method: 'POST',
      token: adminA.token,
      body: { name: `BI Analytics Hospital ${suffix}`, address: '12 BI Blvd' },
    });
    assert.equal(bizARes.status, 201);
    const bizAId = (bizARes.json.data as { id: string }).id;
    createdBusinessIds.push(new mongoose.Types.ObjectId(bizAId));

    const bizBRes = await reqJson('/businesses', {
      method: 'POST',
      token: adminB.token,
      body: { name: `Other Org ${suffix}`, address: '99 Other Way' },
    });
    assert.equal(bizBRes.status, 201);
    const bizBId = (bizBRes.json.data as { id: string }).id;
    createdBusinessIds.push(new mongoose.Types.ObjectId(bizBId));

    const qARes = await reqJson(`/businesses/${bizAId}/queues`, {
      method: 'POST',
      token: adminA.token,
      body: { name: 'Lab Counter', averageServiceTime: 240, status: 'OPEN' },
    });
    assert.equal(qARes.status, 201);
    const qAId = (qARes.json.data as { _id: string })._id;
    createdQueueIds.push(new mongoose.Types.ObjectId(qAId));

    const qBRes = await reqJson(`/businesses/${bizBId}/queues`, {
      method: 'POST',
      token: adminB.token,
      body: { name: 'Private Counter', averageServiceTime: 180, status: 'OPEN' },
    });
    assert.equal(qBRes.status, 201);
    const qBId = (qBRes.json.data as { _id: string })._id;
    createdQueueIds.push(new mongoose.Types.ObjectId(qBId));

    const assignRes = await reqJson(`/businesses/${bizAId}/staff`, {
      method: 'POST',
      token: adminA.token,
      body: { email: staffA.email, assignedQueues: [qAId] },
    });
    assert.equal(assignRes.status, 201);

    // Customer 1 joins, gets called, served, completed -> ServiceHistory + prediction recorded
    const join1 = await reqJson(`/queues/${qAId}/tickets`, {
      method: 'POST',
      token: cust1.token,
    });
    assert.equal(join1.status, 201);
    const t1Id = (join1.json.data as { id: string }).id;

    assert.equal((await reqJson(`/queues/${qAId}/call-next`, { method: 'POST', token: staffA.token })).status, 200);
    assert.equal((await reqJson(`/tickets/${t1Id}/serve`, { method: 'POST', token: staffA.token })).status, 200);
    assert.equal((await reqJson(`/tickets/${t1Id}/complete`, { method: 'POST', token: staffA.token })).status, 200);

    // Customer 2 joins & stays WAITING
    const join2 = await reqJson(`/queues/${qAId}/tickets`, {
      method: 'POST',
      token: cust2.token,
    });
    assert.equal(join2.status, 201);

    // Verify ServiceHistory persisted predictedWaitingDuration alongside waitingDuration
    const savedHistory = await ServiceHistory.findOne({ ticketId: t1Id }).exec();
    assert.ok(savedHistory, 'ServiceHistory record must be created on markServed');
    assert.ok(
      typeof savedHistory.predictedWaitingDuration === 'number',
      'ServiceHistory must record join-time predictedWaitingDuration'
    );

    // Verify BI dashboard aggregation as Admin A
    const dashRes = await reqJson(`/analytics/businesses/${bizAId}/dashboard?days=30`, {
      token: adminA.token,
    });
    assert.equal(dashRes.status, 200);
    const dash = dashRes.json.data as BusinessAnalyticsDashboardDto;
    assert.equal(dash.summary.totalServed, 1);
    assert.equal(dash.summary.totalWaitingNow, 1);
    assert.equal(dash.summary.totalTickets, 2);
    assert.equal(dash.forecast.reliable, false);
    assert.equal(dash.forecast.status, 'INSUFFICIENT_DATA');
    assert.ok(dash.hourlyTraffic.length >= 1);
    assert.ok(dash.dailyTraffic.length >= 1);
    assert.ok(dash.staffRecommendations.length >= 1);

    // Verify cross-business isolation
    const crossAdminRes = await reqJson(`/analytics/businesses/${bizAId}/dashboard`, {
      token: adminB.token,
    });
    assert.equal(crossAdminRes.status, 403);
    assert.equal((crossAdminRes.json.error as { code: string }).code, 'CROSS_BUSINESS_FORBIDDEN');

    const crossQueueFilterRes = await reqJson(
      `/analytics/businesses/${bizAId}/dashboard?queueId=${qBId}`,
      { token: adminA.token }
    );
    assert.equal(crossQueueFilterRes.status, 403);
    assert.equal(
      (crossQueueFilterRes.json.error as { code: string }).code,
      'CROSS_BUSINESS_FORBIDDEN'
    );

    // Verify CSV download endpoint
    const csvRes = await reqJson(`/analytics/businesses/${bizAId}/export.csv`, {
      token: adminA.token,
    });
    assert.equal(csvRes.status, 200);
    assert.ok((csvRes.headers.get('content-type') || '').includes('text/csv'));
    assert.ok(csvRes.text.includes('QueueLess 2.0 Business Intelligence Export'));
    assert.ok(!csvRes.text.includes(cust1.email));
    console.log('[verify:bi] PASS (6): Live Atlas $facet aggregations, ServiceHistory forecast recording, CSV download, and cross-business isolation verified.');
  } finally {
    if (createdQueueIds.length > 0) {
      await ServiceHistory.deleteMany({ queueId: { $in: createdQueueIds } });
      await QueueEvent.deleteMany({ queueId: { $in: createdQueueIds } });
      await Ticket.deleteMany({ queueId: { $in: createdQueueIds } });
      await Queue.deleteMany({ _id: { $in: createdQueueIds } });
    }
    if (createdBusinessIds.length > 0) {
      await BusinessStaff.deleteMany({ businessId: { $in: createdBusinessIds } });
      await Business.deleteMany({ _id: { $in: createdBusinessIds } });
    }
    if (createdUserIds.length > 0) {
      await RefreshToken.deleteMany({ userId: { $in: createdUserIds } });
      await User.deleteMany({ _id: { $in: createdUserIds } });
    }
    await new Promise<void>((resolve) => liveServer.close(() => resolve()));
    await disconnectDatabase();
  }
};

runBiVerification()
  .then(() => {
    console.log('[verify:bi] All Stage 11 BI verification checks passed.');
  })
  .catch((err) => {
    console.error('[verify:bi] Verification failed:', err);
    process.exitCode = 1;
  });
