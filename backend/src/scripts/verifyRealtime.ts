import assert from 'node:assert/strict';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import jwt from 'jsonwebtoken';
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

const waitForEvent = <T = Record<string, unknown>>(
  socket: Socket,
  eventName: string,
  predicate: (payload: T) => boolean = () => true,
  timeoutMs = 5000
): Promise<T> => {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(eventName, listener);
      reject(new Error(`Timed out waiting for socket event "${eventName}" after ${timeoutMs}ms`));
    }, timeoutMs);

    const listener = (payload: T) => {
      if (predicate(payload)) {
        clearTimeout(timer);
        socket.off(eventName, listener);
        resolve(payload);
      }
    };

    socket.on(eventName, listener);
  });
};

const connectSocket = (
  wsUrl: string,
  token?: string
): Promise<{ socket: Socket; initialStatus: Record<string, unknown> }> => {
  return new Promise((resolve, reject) => {
    const socket = ioClient(wsUrl, {
      auth: token ? { token } : undefined,
      transports: ['websocket'],
      reconnection: false,
      timeout: 5000,
    });

    const onError = (err: Error) => {
      socket.disconnect();
      reject(err);
    };

    socket.once('connect_error', onError);
    socket.once('connection_status', (statusPayload: Record<string, unknown>) => {
      socket.off('connect_error', onError);
      resolve({ socket, initialStatus: statusPayload });
    });
  });
};

const expectConnectRejection = (wsUrl: string, token?: string): Promise<string> => {
  return new Promise((resolve, reject) => {
    const socket = ioClient(wsUrl, {
      auth: token ? { token } : undefined,
      transports: ['websocket'],
      reconnection: false,
      timeout: 5000,
    });

    const timer = setTimeout(() => {
      socket.disconnect();
      reject(new Error('Expected socket handshake rejection, but timed out'));
    }, 5000);

    socket.once('connect', () => {
      clearTimeout(timer);
      socket.disconnect();
      reject(new Error('Socket connected unexpectedly without valid credentials'));
    });

    socket.once('connect_error', (err) => {
      clearTimeout(timer);
      socket.disconnect();
      resolve(err.message);
    });
  });
};

const emitWithAck = <T = Record<string, unknown>>(
  socket: Socket,
  eventName: string,
  payload: unknown
): Promise<T> => {
  return new Promise((resolve, reject) => {
    socket.timeout(5000).emit(eventName, payload, (err: Error | null, ack: T) => {
      if (err) {
        reject(err);
        return;
      }
      resolve(ack);
    });
  });
};

const runRealtimeVerification = async (): Promise<void> => {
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
  const openSockets: Socket[] = [];

  try {
    const registerUser = async (name: string, email: string, role: string) => {
      const res = await requestJson(baseUrl, '/auth/register', {
        method: 'POST',
        body: { name, email, password, role },
      });
      assert.equal(res.status, 201);
      const data = res.body.data as { user: { id: string }; accessToken: string };
      createdUserIds.push(new mongoose.Types.ObjectId(data.user.id));
      return { id: data.user.id, token: data.accessToken, name, email };
    };

    const adminA = await registerUser('RT Admin A', `rt-admin-a-${suffix}@queueless.test`, 'ADMIN');
    const adminB = await registerUser('RT Admin B', `rt-admin-b-${suffix}@queueless.test`, 'ADMIN');
    const assignedStaff = await registerUser(
      'RT Assigned Staff',
      `rt-staff-a-${suffix}@queueless.test`,
      'STAFF'
    );
    const unassignedStaff = await registerUser(
      'RT Unassigned Staff',
      `rt-staff-u-${suffix}@queueless.test`,
      'STAFF'
    );
    const customer1 = await registerUser('RT Customer 1', `rt-cust1-${suffix}@queueless.test`, 'CUSTOMER');
    const customer2 = await registerUser('RT Customer 2', `rt-cust2-${suffix}@queueless.test`, 'CUSTOMER');
    const customer3 = await registerUser('RT Customer 3', `rt-cust3-${suffix}@queueless.test`, 'CUSTOMER');

    // Create Business A, Queue A (OPEN), and assign assignedStaff ONLY
    const bizRes = await requestJson(baseUrl, '/businesses', {
      method: 'POST',
      token: adminA.token,
      body: {
        name: `Realtime Clinic ${suffix}`,
        description: 'Live socket clinic',
        address: '101 Socket Ave',
      },
    });
    assert.equal(bizRes.status, 201);
    const businessAId = (bizRes.body.data as { id: string }).id;
    createdBusinessIds.push(new mongoose.Types.ObjectId(businessAId));

    const queueRes = await requestJson(baseUrl, `/businesses/${businessAId}/queues`, {
      method: 'POST',
      token: adminA.token,
      body: { name: 'Main Desk', averageServiceTime: 180, status: 'OPEN' },
    });
    assert.equal(queueRes.status, 201);
    const queueAId = (queueRes.body.data as { _id: string })._id;
    createdQueueIds.push(new mongoose.Types.ObjectId(queueAId));

    const staffAssignRes = await requestJson(baseUrl, `/businesses/${businessAId}/staff`, {
      method: 'POST',
      token: adminA.token,
      body: { email: assignedStaff.email, assignedQueues: [queueAId] },
    });
    assert.equal(staffAssignRes.status, 201);

    // 1. Socket Authentication Rejection checks
    const unauthErr = await expectConnectRejection(origin);
    assert.equal(unauthErr, 'UNAUTHENTICATED');

    const invalidErr = await expectConnectRejection(origin, 'not.a.valid.jwt');
    assert.equal(invalidErr, 'INVALID_TOKEN');

    const expiredJwt = jwt.sign(
      { sub: customer1.id, email: customer1.email, role: 'CUSTOMER' },
      env.jwtAccessSecret,
      { expiresIn: -10 }
    );
    const expiredErr = await expectConnectRejection(origin, expiredJwt);
    assert.equal(expiredErr, 'TOKEN_EXPIRED');
    console.log('[verify:realtime] PASS: Unauthenticated, malformed, and expired JWT handshakes rejected.');

    // 2. Connect multiple authorized clients concurrently
    const [staffConn, unassignedConn, adminBConn, cust1Conn, cust2Conn, cust3Conn] =
      await Promise.all([
        connectSocket(origin, assignedStaff.token),
        connectSocket(origin, unassignedStaff.token),
        connectSocket(origin, adminB.token),
        connectSocket(origin, customer1.token),
        connectSocket(origin, customer2.token),
        connectSocket(origin, customer3.token),
      ]);
    openSockets.push(
      staffConn.socket,
      unassignedConn.socket,
      adminBConn.socket,
      cust1Conn.socket,
      cust2Conn.socket,
      cust3Conn.socket
    );

    assert.equal(staffConn.initialStatus.status, 'connected');
    assert.equal(cust1Conn.initialStatus.status, 'connected');
    console.log('[verify:realtime] PASS: Multiple authenticated sessions connected with connection_status.');

    // 3. Room Authorization & Duplicate Subscription checks
    const deniedUnassigned = await emitWithAck(unassignedConn.socket, 'join_queue_room', {
      queueId: queueAId,
    });
    assert.equal(deniedUnassigned.ok, false);
    assert.equal(deniedUnassigned.code, 'QUEUE_ACCESS_FORBIDDEN');

    const deniedOtherAdmin = await emitWithAck(adminBConn.socket, 'join_queue_room', {
      queueId: queueAId,
    });
    assert.equal(deniedOtherAdmin.ok, false);
    assert.equal(deniedOtherAdmin.code, 'CROSS_BUSINESS_FORBIDDEN');

    const staffJoin = await emitWithAck(staffConn.socket, 'join_queue_room', { queueId: queueAId });
    assert.equal(staffJoin.ok, true);
    assert.equal(staffJoin.channel, 'staff');

    const cust1Join1 = await emitWithAck(cust1Conn.socket, 'join_queue_room', { queueId: queueAId });
    assert.equal(cust1Join1.ok, true);
    assert.equal(cust1Join1.channel, 'customer');
    assert.equal(cust1Join1.alreadyJoined, false);

    // Duplicate join attempt must report alreadyJoined: true instead of duplicating room subscriptions
    const cust1Join2 = await emitWithAck(cust1Conn.socket, 'join_queue_room', { queueId: queueAId });
    assert.equal(cust1Join2.ok, true);
    assert.equal(cust1Join2.alreadyJoined, true);

    const cust2Join = await emitWithAck(cust2Conn.socket, 'join_queue_room', { queueId: queueAId });
    assert.equal(cust2Join.ok, true);
    const cust3Join = await emitWithAck(cust3Conn.socket, 'join_queue_room', { queueId: queueAId });
    assert.equal(cust3Join.ok, true);

    console.log('[verify:realtime] PASS: Room authorization, cross-business isolation, and deduplication verified.');

    // 4. Application-level ping/pong RTT diagnostic
    const clientSentAt = Date.now();
    const pingAck = await emitWithAck<{
      ok: boolean;
      clientSentAt: number;
      serverReceivedAt: number;
      serverTimestamp: string;
    }>(cust1Conn.socket, 'ping', { clientSentAt });
    assert.equal(pingAck.ok, true);
    assert.equal(pingAck.clientSentAt, clientSentAt);
    assert.ok(typeof pingAck.serverReceivedAt === 'number');
    assert.ok(Date.now() - clientSentAt >= 0);
    console.log('[verify:realtime] PASS: Application-level ping/pong RTT measurement verified.');

    // Track unauthorized spy sockets to prove zero cross-tenant leakage
    let leakedEventsCount = 0;
    for (const evt of [
      'queue_updated',
      'ticket_created',
      'ticket_called',
      'ticket_serving',
      'ticket_served',
      'ticket_skipped',
      'ticket_cancelled',
    ]) {
      unassignedConn.socket.on(evt, () => {
        leakedEventsCount += 1;
      });
      adminBConn.socket.on(evt, () => {
        leakedEventsCount += 1;
      });
    }

    // 5. Live multi-session ticket lifecycle & PII stripping verification
    const staffCreatedP = waitForEvent(staffConn.socket, 'ticket_created');
    const cust2CreatedP = waitForEvent(cust2Conn.socket, 'ticket_created');
    const cust2QueueUpdatedP = waitForEvent(cust2Conn.socket, 'queue_updated');

    const join1Res = await requestJson(baseUrl, `/queues/${queueAId}/tickets`, {
      method: 'POST',
      token: customer1.token,
    });
    assert.equal(join1Res.status, 201);
    const ticket1Id = (join1Res.body.data as { id: string }).id;

    const [staffCreatedPayload, cust2CreatedPayload, cust2QueueUpdated] = await Promise.all([
      staffCreatedP,
      cust2CreatedP,
      cust2QueueUpdatedP,
    ]);

    assert.equal(staffCreatedPayload.customerName, customer1.name, 'Staff room sees customerName');
    assert.equal(
      cust2CreatedPayload.customerName,
      undefined,
      'Customer room MUST NOT expose other customerName PII'
    );
    assert.equal(
      cust2CreatedPayload.customerEmail,
      undefined,
      'Customer room MUST NOT expose customerEmail PII'
    );
    assert.equal(
      cust2CreatedPayload.customerId,
      undefined,
      'Customer room MUST NOT expose customerId PII'
    );
    assert.equal(cust2QueueUpdated.waitingCount, 1);

    // Customer 2 & Customer 3 also join Queue A
    const join2Res = await requestJson(baseUrl, `/queues/${queueAId}/tickets`, {
      method: 'POST',
      token: customer2.token,
    });
    assert.equal(join2Res.status, 201);
    const ticket2Id = (join2Res.body.data as { id: string }).id;

    const join3Res = await requestJson(baseUrl, `/queues/${queueAId}/tickets`, {
      method: 'POST',
      token: customer3.token,
    });
    assert.equal(join3Res.status, 201);
    const ticket3Id = (join3Res.body.data as { id: string }).id;

    // Staff Call Next -> ticket_called
    const cust1CalledP = waitForEvent(
      cust1Conn.socket,
      'ticket_called',
      (p) => p.id === ticket1Id
    );
    const staffCalledP = waitForEvent(
      staffConn.socket,
      'ticket_called',
      (p) => p.id === ticket1Id
    );
    const call1Res = await requestJson(baseUrl, `/queues/${queueAId}/call-next`, {
      method: 'POST',
      token: assignedStaff.token,
    });
    assert.equal(call1Res.status, 200);
    await Promise.all([cust1CalledP, staffCalledP]);

    // Staff Start Serving -> ticket_serving
    const cust1ServingP = waitForEvent(
      cust1Conn.socket,
      'ticket_serving',
      (p) => p.id === ticket1Id
    );
    const serve1Res = await requestJson(baseUrl, `/tickets/${ticket1Id}/serve`, {
      method: 'POST',
      token: assignedStaff.token,
    });
    assert.equal(serve1Res.status, 200);
    await cust1ServingP;

    // Staff Complete -> ticket_served
    const staffServedP = waitForEvent(
      staffConn.socket,
      'ticket_served',
      (p) => p.id === ticket1Id
    );
    const complete1Res = await requestJson(baseUrl, `/tickets/${ticket1Id}/complete`, {
      method: 'POST',
      token: assignedStaff.token,
    });
    assert.equal(complete1Res.status, 200);
    await staffServedP;

    // Customer 2 cancels -> ticket_cancelled + queue_updated
    const staffCancelP = waitForEvent(
      staffConn.socket,
      'ticket_cancelled',
      (p) => p.id === ticket2Id
    );
    const cancel2Res = await requestJson(baseUrl, `/tickets/${ticket2Id}/cancel`, {
      method: 'POST',
      token: customer2.token,
    });
    assert.equal(cancel2Res.status, 200);
    await staffCancelP;

    // Staff calls next (ticket 3) and skips -> ticket_skipped
    const call3Res = await requestJson(baseUrl, `/queues/${queueAId}/call-next`, {
      method: 'POST',
      token: assignedStaff.token,
    });
    assert.equal(call3Res.status, 200);
    const cust3SkippedP = waitForEvent(
      cust3Conn.socket,
      'ticket_skipped',
      (p) => p.id === ticket3Id
    );
    const skip3Res = await requestJson(baseUrl, `/tickets/${ticket3Id}/skip`, {
      method: 'POST',
      token: assignedStaff.token,
    });
    assert.equal(skip3Res.status, 200);
    await cust3SkippedP;

    assert.equal(leakedEventsCount, 0, 'Unauthorized sockets must receive zero room events');
    console.log('[verify:realtime] PASS: All ticket lifecycle events pushed live without PII leaks.');

    // 6. Disconnect -> Offline Mutation -> Reconnect & Resynchronization check
    cust2Conn.socket.disconnect();

    const pauseRes = await requestJson(baseUrl, `/queues/${queueAId}/pause`, {
      method: 'POST',
      token: adminA.token,
    });
    assert.equal(pauseRes.status, 200);

    const resumeRes = await requestJson(baseUrl, `/queues/${queueAId}/resume`, {
      method: 'POST',
      token: adminA.token,
    });
    assert.equal(resumeRes.status, 200);

    const reconnectedCust2 = await connectSocket(origin, customer2.token);
    openSockets.push(reconnectedCust2.socket);
    const rejoinAck = await emitWithAck(reconnectedCust2.socket, 'join_queue_room', {
      queueId: queueAId,
    });
    assert.equal(rejoinAck.ok, true);

    const syncAck = await emitWithAck<{
      ok: boolean;
      channel: string;
      queue: { status: string; waitingCount: number };
      myTicket: unknown;
    }>(reconnectedCust2.socket, 'request_queue_sync', { queueId: queueAId });
    assert.equal(syncAck.ok, true);
    assert.equal(syncAck.channel, 'customer');
    assert.equal(syncAck.queue.status, 'OPEN');
    assert.equal(syncAck.queue.waitingCount, 0);
    assert.equal(syncAck.myTicket, null);

    // Authoritative REST resync check
    const restResyncTicket = await requestJson(baseUrl, `/tickets/${ticket2Id}`, {
      token: customer2.token,
    });
    assert.equal(restResyncTicket.status, 200);
    assert.equal((restResyncTicket.body.data as { status: string }).status, 'CANCELLED');
    console.log('[verify:realtime] PASS: Disconnect -> reconnect -> socket + REST resynchronization verified.');

    // 7. Leave room verification
    const leaveAck = await emitWithAck(cust1Conn.socket, 'leave_queue_room', { queueId: queueAId });
    assert.equal(leaveAck.ok, true);
    let postLeaveQueueUpdates = 0;
    cust1Conn.socket.on('queue_updated', () => {
      postLeaveQueueUpdates += 1;
    });
    await requestJson(baseUrl, `/queues/${queueAId}/pause`, {
      method: 'POST',
      token: adminA.token,
    });
    await new Promise((r) => setTimeout(r, 250));
    assert.equal(postLeaveQueueUpdates, 0, 'Left room socket must not receive subsequent queue_updated');
    console.log('[verify:realtime] PASS: leave_queue_room stops further room broadcasts.');
  } finally {
    for (const sock of openSockets) {
      if (sock.connected) {
        sock.disconnect();
      }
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

runRealtimeVerification()
  .then(() => {
    console.log('[verify:realtime] All Stage 8 real-time & diagnostics checks succeeded.');
    process.exit(0);
  })
  .catch((err) => {
    console.error('[verify:realtime] Verification failed:', err);
    process.exit(1);
  });
