import assert from 'node:assert/strict';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import mongoose from 'mongoose';
import { io as ioClient, type Socket } from 'socket.io-client';
import app from '../app';
import { connectDatabase, disconnectDatabase } from '../config/database';
import { env } from '../config/env';
import { closeSocketServer, initSocketServer } from '../config/socket';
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

interface ExplainStage {
  stage?: string;
  inputStage?: ExplainStage;
  inputStages?: ExplainStage[];
}

function collectPlanStages(stage: ExplainStage | undefined, acc: string[] = []): string[] {
  if (!stage) return acc;
  if (stage.stage) acc.push(stage.stage);
  if (stage.inputStage) collectPlanStages(stage.inputStage, acc);
  if (Array.isArray(stage.inputStages)) {
    for (const child of stage.inputStages) {
      collectPlanStages(child, acc);
    }
  }
  return acc;
}

const requestRaw = async (
  baseUrl: string,
  path: string,
  options: {
    method?: string;
    headers?: Record<string, string>;
    body?: string;
  } = {}
) => {
  const res = await fetch(`${baseUrl}${path}`, {
    method: options.method ?? 'GET',
    headers: options.headers,
    body: options.body,
  });
  const text = await res.text();
  let json: Record<string, unknown> = {};
  try {
    json = JSON.parse(text) as Record<string, unknown>;
  } catch {
    // non-json
  }
  return { status: res.status, headers: res.headers, json, text };
};

const connectSocket = (origin: string, token: string): Promise<Socket> => {
  return new Promise((resolve, reject) => {
    const socket = ioClient(origin, {
      auth: { token },
      transports: ['websocket'],
      reconnection: false,
      timeout: 6000,
    });
    const timer = setTimeout(() => {
      socket.disconnect();
      reject(new Error('Socket connect timeout'));
    }, 6000);
    socket.once('connect_error', (err) => {
      clearTimeout(timer);
      socket.disconnect();
      reject(err);
    });
    socket.once('connection_status', () => {
      clearTimeout(timer);
      resolve(socket);
    });
  });
};

const runSecurityAndPerfVerification = async (): Promise<void> => {
  await connectDatabase();
  await syncAllModelIndexes();

  const httpServer = http.createServer(app);
  initSocketServer(httpServer);
  await new Promise<void>((resolve) => httpServer.listen(0, '127.0.0.1', resolve));

  const address = httpServer.address() as AddressInfo;
  const origin = `http://127.0.0.1:${address.port}`;
  const baseUrl = `${origin}/api`;

  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const password = 'Password123!';
  const createdUserIds: mongoose.Types.ObjectId[] = [];
  const createdBusinessIds: mongoose.Types.ObjectId[] = [];
  const createdQueueIds: mongoose.Types.ObjectId[] = [];
  const sockets: Socket[] = [];

  try {
    // 1. Security Headers, CORS Allowlist & Rate-Limit Header checks
    const allowedOrigin = env.corsOrigins[0] || 'http://localhost:5173';
    const goodCors = await requestRaw(baseUrl, '/health', {
      headers: { Origin: allowedOrigin },
    });
    assert.equal(goodCors.status, 200);
    assert.equal(goodCors.headers.get('access-control-allow-origin'), allowedOrigin);
    assert.equal(goodCors.headers.get('x-content-type-options'), 'nosniff');
    assert.ok(goodCors.headers.get('ratelimit'), 'RateLimit draft-7 header must be present');

    const badCors = await requestRaw(baseUrl, '/health', {
      headers: { Origin: 'https://evil-attacker.example.com' },
    });
    assert.equal(badCors.headers.get('access-control-allow-origin'), null);
    console.log('[verify:stage12] PASS (Security 1): Helmet, CORS allowlist, and rate-limit headers verified.');

    // 2. NoSQL Operator Injection, Malformed JSON & Unsigned JWT rejection
    const nosqlBody = await requestRaw(baseUrl, '/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: { $ne: null }, password: 'x' }),
    });
    assert.equal(nosqlBody.status, 400);
    assert.equal((nosqlBody.json.error as { code: string }).code, 'UNSAFE_INPUT');

    const dottedKeyBody = await requestRaw(baseUrl, '/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{"user.role":"ADMIN","password":"x"}',
    });
    assert.equal(dottedKeyBody.status, 400);
    assert.equal((dottedKeyBody.json.error as { code: string }).code, 'UNSAFE_INPUT');

    const badJson = await requestRaw(baseUrl, '/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{"email":',
    });
    assert.equal(badJson.status, 400);
    assert.equal((badJson.json.error as { code: string }).code, 'INVALID_JSON');

    // Craft unsigned JWT (`alg: none`)
    const headerB64 = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
    const payloadB64 = Buffer.from(
      JSON.stringify({ sub: '670000000000000000000001', email: 'a@b.com', role: 'ADMIN' })
    ).toString('base64url');
    const algNoneJwt = `${headerB64}.${payloadB64}.`;
    const algNoneRes = await requestRaw(baseUrl, '/auth/me', {
      headers: { Authorization: `Bearer ${algNoneJwt}` },
    });
    assert.equal(algNoneRes.status, 401);
    assert.equal((algNoneRes.json.error as { code: string }).code, 'INVALID_TOKEN');
    console.log('[verify:stage12] PASS (Security 2): NoSQL operator injection, dotted keys, malformed JSON, and alg:none JWT blocked.');

    // Setup 1 Admin, 1 Staff, and 20 Customers for Load & Performance testing
    const regUser = async (name: string, email: string, role: string) => {
      const res = await requestRaw(baseUrl, '/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, password, role }),
      });
      assert.equal(res.status, 201);
      const data = res.json.data as { user: { id: string }; accessToken: string };
      createdUserIds.push(new mongoose.Types.ObjectId(data.user.id));
      return { id: data.user.id, email, token: data.accessToken };
    };

    const admin = await regUser('Perf Admin', `s12-admin-${suffix}@queueless.test`, 'ADMIN');
    const staff = await regUser('Perf Staff', `s12-staff-${suffix}@queueless.test`, 'STAFF');
    const customers = await Promise.all(
      Array.from({ length: 20 }, (_, i) =>
        regUser(`Load Customer ${i + 1}`, `s12-cust-${i + 1}-${suffix}@queueless.test`, 'CUSTOMER')
      )
    );

    const bizRes = await requestRaw(baseUrl, '/businesses', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${admin.token}` },
      body: JSON.stringify({ name: `Stress Center ${suffix}`, address: '777 Perf Way' }),
    });
    assert.equal(bizRes.status, 201);
    const bizId = (bizRes.json.data as { id: string }).id;
    createdBusinessIds.push(new mongoose.Types.ObjectId(bizId));

    const queueRes = await requestRaw(baseUrl, `/businesses/${bizId}/queues`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${admin.token}` },
      body: JSON.stringify({ name: 'High Throughput Desk', averageServiceTime: 180, status: 'OPEN' }),
    });
    assert.equal(queueRes.status, 201);
    const queueId = (queueRes.json.data as { _id: string })._id;
    createdQueueIds.push(new mongoose.Types.ObjectId(queueId));

    const assignRes = await requestRaw(baseUrl, `/businesses/${bizId}/staff`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${admin.token}` },
      body: JSON.stringify({ email: staff.email, assignedQueues: [queueId] }),
    });
    assert.equal(assignRes.status, 201);

    // 3. 20 Simultaneous Customers Joining Queue
    const t0Join = Date.now();
    const joinResults = await Promise.all(
      customers.map((c) =>
        requestRaw(baseUrl, `/queues/${queueId}/tickets`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${c.token}` },
        })
      )
    );
    const joinElapsedMs = Date.now() - t0Join;

    const numbers = joinResults.map((r) => {
      assert.equal(r.status, 201);
      return (r.json.data as { ticketNumber: number }).ticketNumber;
    });
    numbers.sort((a, b) => a - b);
    assert.deepEqual(
      numbers,
      Array.from({ length: 20 }, (_, idx) => idx + 1)
    );
    console.log(
      `[verify:stage12] PASS (Perf 1): 20 simultaneous customers issued sequential tickets [1..20] in ${joinElapsedMs}ms.`
    );

    // 4. 15 Simultaneous Authenticated Socket.IO Connections + Call Next Broadcast Fan-Out
    const t0Sock = Date.now();
    const connectedCustomers = await Promise.all(
      customers.slice(0, 14).map((c) => connectSocket(origin, c.token))
    );
    const connectedStaff = await connectSocket(origin, staff.token);
    sockets.push(...connectedCustomers, connectedStaff);

    await Promise.all(
      sockets.map(
        (s) =>
          new Promise<void>((resolve, reject) => {
            s.timeout(5000).emit(
              'join_queue_room',
              { queueId },
              (err: Error | null, ack: { ok: boolean }) => {
                if (err || !ack?.ok) reject(err || new Error('Room join failed'));
                else resolve();
              }
            );
          })
      )
    );
    const sockSetupMs = Date.now() - t0Sock;

    const t0Broadcast = Date.now();
    const broadcastPromises = sockets.map(
      (s) =>
        new Promise<number>((resolve, reject) => {
          const timer = setTimeout(() => reject(new Error('Broadcast fan-out timeout')), 5000);
          s.once('ticket_called', () => {
            clearTimeout(timer);
            resolve(Date.now() - t0Broadcast);
          });
        })
    );

    const callRes = await requestRaw(baseUrl, `/queues/${queueId}/call-next`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${staff.token}` },
    });
    assert.equal(callRes.status, 200);

    const fanoutLatencies = await Promise.all(broadcastPromises);
    const maxFanoutMs = Math.max(...fanoutLatencies);
    console.log(
      `[verify:stage12] PASS (Perf 2): 15 concurrent sockets subscribed in ${sockSetupMs}ms; Call Next broadcast fan-out max=${maxFanoutMs}ms.`
    );

    // 5. Optimized N+1-free Staff listQueueTickets timing
    const t0List = Date.now();
    const listRes = await requestRaw(baseUrl, `/queues/${queueId}/tickets`, {
      headers: { Authorization: `Bearer ${staff.token}` },
    });
    const listElapsedMs = Date.now() - t0List;
    assert.equal(listRes.status, 200);
    const listData = listRes.json.data as {
      tickets: Array<{ status: string; queuePosition: number | null }>;
    };
    assert.equal(listData.tickets.length, 20);
    console.log(
      `[verify:stage12] PASS (Perf 3): Optimized listQueueTickets (20 tickets) returned in ${listElapsedMs}ms.`
    );

    // 6. MongoDB Index Explain Checks (IXSCAN verification, zero COLLSCAN)
    const queueObjId = new mongoose.Types.ObjectId(queueId);
    const bizObjId = new mongoose.Types.ObjectId(bizId);

    const explainCallNext = await Ticket.collection
      .find({ queueId: queueObjId, status: 'WAITING' })
      .sort({ ticketNumber: 1 })
      .explain('executionStats');
    const callNextStages = collectPlanStages(
      explainCallNext.queryPlanner?.winningPlan as ExplainStage
    );
    assert.ok(callNextStages.includes('IXSCAN'), `Expected IXSCAN, got ${callNextStages.join('->')}`);
    assert.ok(!callNextStages.includes('COLLSCAN'), 'Must not COLLSCAN on call-next');

    const explainBiTickets = await Ticket.collection
      .find({
        queueId: queueObjId,
        joinedAt: { $gte: new Date(Date.now() - 86400000), $lte: new Date() },
        status: 'SERVED',
      })
      .explain('executionStats');
    const biTicketStages = collectPlanStages(
      explainBiTickets.queryPlanner?.winningPlan as ExplainStage
    );
    assert.ok(biTicketStages.includes('IXSCAN'), `Expected IXSCAN, got ${biTicketStages.join('->')}`);
    assert.ok(!biTicketStages.includes('COLLSCAN'), 'Must not COLLSCAN on BI ticket query');

    const explainHistory = await ServiceHistory.collection
      .find({ queueId: queueObjId })
      .sort({ createdAt: -1 })
      .limit(20)
      .explain('executionStats');
    const historyStages = collectPlanStages(
      explainHistory.queryPlanner?.winningPlan as ExplainStage
    );
    assert.ok(historyStages.includes('IXSCAN'), `Expected IXSCAN, got ${historyStages.join('->')}`);
    assert.ok(!historyStages.includes('COLLSCAN'), 'Must not COLLSCAN on ServiceHistory query');

    const explainStaff = await BusinessStaff.collection
      .find({ businessId: bizObjId, assignedQueues: queueObjId })
      .explain('executionStats');
    const staffStages = collectPlanStages(explainStaff.queryPlanner?.winningPlan as ExplainStage);
    assert.ok(staffStages.includes('IXSCAN'), `Expected IXSCAN, got ${staffStages.join('->')}`);
    assert.ok(!staffStages.includes('COLLSCAN'), 'Must not COLLSCAN on BusinessStaff query');

    console.log(
      '[verify:stage12] PASS (Perf 4): All 4 hot MongoDB queries verified using IXSCAN (0 COLLSCAN).'
    );
  } finally {
    for (const s of sockets) {
      if (s.connected) s.disconnect();
    }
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
    await closeSocketServer();
    await new Promise<void>((resolve) => httpServer.close(() => resolve()));
    await disconnectDatabase();
  }
};

runSecurityAndPerfVerification()
  .then(() => {
    console.log('[verify:stage12] All security, concurrency, and performance checks succeeded.');
  })
  .catch((err) => {
    console.error('[verify:stage12] Verification failed:', err);
    process.exitCode = 1;
  });
