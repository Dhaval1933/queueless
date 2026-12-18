import assert from 'node:assert/strict';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import mongoose from 'mongoose';
import app from '../app';
import { connectDatabase, disconnectDatabase } from '../config/database';
import {
  Business,
  Queue,
  QueueEvent,
  RefreshToken,
  Ticket,
  User,
  syncAllModelIndexes,
} from '../models';

interface JsonResponse {
  status: number;
  body: Record<string, unknown>;
}

const requestJson = async (
  baseUrl: string,
  path: string,
  options: { method?: string; body?: unknown; token?: string } = {}
): Promise<JsonResponse> => {
  const headers: Record<string, string> = {};
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (options.token) {
    headers.Authorization = `Bearer ${options.token}`;
  }

  const res = await fetch(`${baseUrl}${path}`, {
    method: options.method ?? 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  const body = (await res.json()) as Record<string, unknown>;
  return { status: res.status, body };
};

const runQrVerification = async (): Promise<void> => {
  await connectDatabase();
  await syncAllModelIndexes();

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${address.port}/api`;

  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const password = 'Password123!';
  const createdUserIds: mongoose.Types.ObjectId[] = [];
  const createdBusinessIds: mongoose.Types.ObjectId[] = [];
  const createdQueueIds: mongoose.Types.ObjectId[] = [];

  try {
    const registerUser = async (name: string, email: string, role: string) => {
      const res = await requestJson(baseUrl, '/auth/register', {
        method: 'POST',
        body: { name, email, password, role },
      });
      assert.equal(res.status, 201);
      const data = res.body.data as { user: { id: string }; accessToken: string };
      createdUserIds.push(new mongoose.Types.ObjectId(data.user.id));
      return { id: data.user.id, token: data.accessToken };
    };

    const adminA = await registerUser('QR Admin A', `qr-admin-a-${suffix}@queueless.test`, 'ADMIN');
    const adminB = await registerUser('QR Admin B', `qr-admin-b-${suffix}@queueless.test`, 'ADMIN');
    const customer = await registerUser('QR Customer', `qr-cust-${suffix}@queueless.test`, 'CUSTOMER');

    // Create Business & 2 Queues (OPEN + PAUSED)
    const bizRes = await requestJson(baseUrl, '/businesses', {
      method: 'POST',
      token: adminA.token,
      body: {
        name: `Harbor Diagnostics ${suffix}`,
        description: 'Diagnostic center',
        address: '88 Harbor Walk',
      },
    });
    assert.equal(bizRes.status, 201);
    const bizId = (bizRes.body.data as { id: string }).id;
    createdBusinessIds.push(new mongoose.Types.ObjectId(bizId));

    const openQRes = await requestJson(baseUrl, `/businesses/${bizId}/queues`, {
      method: 'POST',
      token: adminA.token,
      body: { name: 'Walk-In Lab', averageServiceTime: 240, status: 'OPEN' },
    });
    assert.equal(openQRes.status, 201);
    const openQ = openQRes.body.data as { _id: string; publicCode: string };
    createdQueueIds.push(new mongoose.Types.ObjectId(openQ._id));

    const pausedQRes = await requestJson(baseUrl, `/businesses/${bizId}/queues`, {
      method: 'POST',
      token: adminA.token,
      body: { name: 'Evening Triage', averageServiceTime: 300, status: 'PAUSED' },
    });
    assert.equal(pausedQRes.status, 201);
    const pausedQ = pausedQRes.body.data as { _id: string; publicCode: string };
    createdQueueIds.push(new mongoose.Types.ObjectId(pausedQ._id));

    assert.ok(openQ.publicCode.startsWith('ql_'), 'publicCode must have opaque ql_ prefix');
    assert.notEqual(openQ.publicCode, openQ._id, 'publicCode must not expose MongoDB _id');
    console.log('[verify:qr] PASS: Opaque publicCode generated per queue.');

    // 1. Public QR lookup must NOT expose internal _id or ownerId
    const publicInfoRes = await requestJson(baseUrl, `/queues/public/${openQ.publicCode}`);
    assert.equal(publicInfoRes.status, 200);
    const publicPayload = publicInfoRes.body.data as Record<string, unknown>;
    assert.equal(publicPayload._id, undefined, 'Internal queue _id must not be exposed');
    assert.equal(publicPayload.id, undefined, 'Internal queue id must not be exposed');
    assert.equal(publicPayload.businessId, undefined, 'Internal businessId must not be exposed');
    const bizObj = publicPayload.business as Record<string, unknown>;
    assert.equal(bizObj._id, undefined, 'Internal business _id must not be exposed');
    assert.equal(bizObj.ownerId, undefined, 'Internal ownerId must not be exposed');
    assert.equal(publicPayload.isJoinable, true);
    console.log('[verify:qr] PASS: Public QR lookup hides internal database identifiers.');

    // 2. Admin QR generation & cross-business protection
    const qrRes = await requestJson(
      baseUrl,
      `/queues/${openQ._id}/qr?origin=${encodeURIComponent('http://192.168.1.50:5173')}`,
      { token: adminA.token }
    );
    assert.equal(qrRes.status, 200);
    const qrData = qrRes.body.data as {
      publicCode: string;
      joinUrl: string;
      qrSvg: string;
      qrPngDataUrl: string;
    };
    assert.equal(qrData.joinUrl, `http://192.168.1.50:5173/q/${openQ.publicCode}`);
    assert.ok(qrData.qrSvg.includes('<svg'), 'Expected SVG QR payload');
    assert.ok(
      qrData.qrPngDataUrl.startsWith('data:image/png;base64,'),
      'Expected PNG data URL QR payload'
    );

    const crossQr = await requestJson(baseUrl, `/queues/${openQ._id}/qr`, {
      token: adminB.token,
    });
    assert.equal(crossQr.status, 403);
    console.log('[verify:qr] PASS: Admin QR SVG/PNG generated and cross-business access blocked (403).');

    // 3. Joining paused queue via publicCode is rejected
    const joinPaused = await requestJson(baseUrl, `/queues/public/${pausedQ.publicCode}/join`, {
      method: 'POST',
      token: customer.token,
    });
    assert.equal(joinPaused.status, 409);
    assert.equal((joinPaused.body.error as { code: string }).code, 'QUEUE_NOT_OPEN');
    console.log('[verify:qr] PASS: Paused queue join via QR rejected (409 QUEUE_NOT_OPEN).');

    // 4. Customer joins open queue via publicCode and receives full Digital Ticket DTO
    const joinOpen = await requestJson(baseUrl, `/queues/public/${openQ.publicCode}/join`, {
      method: 'POST',
      token: customer.token,
    });
    assert.equal(joinOpen.status, 201);
    const ticket = joinOpen.body.data as {
      ticketNumber: number;
      queuePublicCode: string;
      status: string;
      queuePosition: number;
      peopleAhead: number;
      estimatedWaitSeconds: number;
      joinedAt: string;
    };
    assert.equal(ticket.ticketNumber, 1);
    assert.equal(ticket.queuePublicCode, openQ.publicCode);
    assert.equal(ticket.status, 'WAITING');
    assert.equal(ticket.queuePosition, 1);
    assert.equal(ticket.peopleAhead, 0);
    assert.ok(ticket.joinedAt);
    console.log('[verify:qr] PASS: Joined active queue via publicCode and issued ticket #1.');

    // 5. Rotating QR invalidates old publicCode and activates new publicCode
    const rotateRes = await requestJson(baseUrl, `/queues/${openQ._id}/qr/rotate`, {
      method: 'POST',
      token: adminA.token,
    });
    assert.equal(rotateRes.status, 200);
    const rotated = rotateRes.body.data as { publicCode: string };
    assert.notEqual(rotated.publicCode, openQ.publicCode);

    const oldLookup = await requestJson(baseUrl, `/queues/public/${openQ.publicCode}`);
    assert.equal(oldLookup.status, 404);

    const newLookup = await requestJson(baseUrl, `/queues/public/${rotated.publicCode}`);
    assert.equal(newLookup.status, 200);
    console.log('[verify:qr] PASS: QR rotation invalidated old publicCode (404) and enabled new one (200).');

    console.log('[verify:qr] ALL STAGE 7 QR & DIGITAL TICKET CHECKS PASSED.');
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    const cleanupTasks: Promise<unknown>[] = [];
    if (createdQueueIds.length > 0) {
      cleanupTasks.push(QueueEvent.deleteMany({ queueId: { $in: createdQueueIds } }));
      cleanupTasks.push(Ticket.deleteMany({ queueId: { $in: createdQueueIds } }));
      cleanupTasks.push(Queue.deleteMany({ _id: { $in: createdQueueIds } }));
    }
    if (createdBusinessIds.length > 0) {
      cleanupTasks.push(Business.deleteMany({ _id: { $in: createdBusinessIds } }));
    }
    if (createdUserIds.length > 0) {
      cleanupTasks.push(RefreshToken.deleteMany({ userId: { $in: createdUserIds } }));
      cleanupTasks.push(User.deleteMany({ _id: { $in: createdUserIds } }));
    }
    await Promise.all(cleanupTasks);
    await disconnectDatabase();
  }
};

runQrVerification().catch((err) => {
  console.error('[verify:qr] FAILED:', err);
  process.exit(1);
});
