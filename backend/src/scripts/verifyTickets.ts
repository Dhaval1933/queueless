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

const runTicketVerification = async (): Promise<void> => {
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
      return { id: data.user.id, email, token: data.accessToken };
    };

    const admin = await registerUser('Ticket Admin', `tkt-admin-${suffix}@queueless.test`, 'ADMIN');
    const staff = await registerUser('Ticket Staff', `tkt-staff-${suffix}@queueless.test`, 'STAFF');
    const unassignedStaff = await registerUser(
      'Unassigned Staff',
      `tkt-unassigned-${suffix}@queueless.test`,
      'STAFF'
    );

    const customers = await Promise.all(
      Array.from({ length: 12 }, (_, idx) =>
        registerUser(
          `Customer ${idx + 1}`,
          `tkt-cust-${idx + 1}-${suffix}@queueless.test`,
          'CUSTOMER'
        )
      )
    );

    // Setup Business + 2 Queues (Q1 for concurrent join/call-next, Q2 for lifecycle/position tests)
    const bizRes = await requestJson(baseUrl, '/businesses', {
      method: 'POST',
      token: admin.token,
      body: { name: `Ticket Test Clinic ${suffix}`, address: '500 Concurrency Way' },
    });
    assert.equal(bizRes.status, 201);
    const bizId = (bizRes.body.data as { id: string }).id;
    createdBusinessIds.push(new mongoose.Types.ObjectId(bizId));

    const q1Res = await requestJson(baseUrl, `/businesses/${bizId}/queues`, {
      method: 'POST',
      token: admin.token,
      body: { name: 'Concurrency Queue', averageServiceTime: 240, status: 'OPEN' },
    });
    assert.equal(q1Res.status, 201);
    const q1Id = (q1Res.body.data as { _id: string })._id;
    createdQueueIds.push(new mongoose.Types.ObjectId(q1Id));

    const q2Res = await requestJson(baseUrl, `/businesses/${bizId}/queues`, {
      method: 'POST',
      token: admin.token,
      body: { name: 'Lifecycle Queue', averageServiceTime: 180, status: 'OPEN' },
    });
    assert.equal(q2Res.status, 201);
    const q2Id = (q2Res.body.data as { _id: string })._id;
    createdQueueIds.push(new mongoose.Types.ObjectId(q2Id));

    const staffAssign = await requestJson(baseUrl, `/businesses/${bizId}/staff`, {
      method: 'POST',
      token: admin.token,
      body: { email: staff.email, assignedQueues: [q1Id, q2Id] },
    });
    assert.equal(staffAssign.status, 201);

    // TEST 1: Concurrent ticket creation (10 distinct customers joining simultaneously)
    const concurrentJoins = await Promise.all(
      customers.slice(0, 10).map((cust) =>
        requestJson(baseUrl, `/queues/${q1Id}/tickets`, {
          method: 'POST',
          token: cust.token,
        })
      )
    );

    const joinedNumbers = concurrentJoins.map((res) => {
      assert.equal(res.status, 201, `Expected 201 on concurrent join, got ${res.status}`);
      return (res.body.data as { ticketNumber: number }).ticketNumber;
    });
    joinedNumbers.sort((a, b) => a - b);
    assert.deepEqual(joinedNumbers, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);

    const q1AfterBurst = await Queue.findById(q1Id);
    assert.equal(q1AfterBurst?.currentTicketCounter, 10);
    console.log('[verify:tickets] PASS: 10 concurrent ticket creations yielded sequential [1..10].');

    // TEST 2: Duplicate join race (1 customer fires 5 simultaneous joins into q2)
    const dupRaceResults = await Promise.all(
      Array.from({ length: 5 }, () =>
        requestJson(baseUrl, `/queues/${q2Id}/tickets`, {
          method: 'POST',
          token: customers[10].token,
        })
      )
    );
    const dupSuccesses = dupRaceResults.filter((r) => r.status === 201);
    const dupConflicts = dupRaceResults.filter((r) => r.status === 409);
    assert.equal(dupSuccesses.length, 1, 'Exactly 1 concurrent join by same customer must succeed');
    assert.equal(dupConflicts.length, 4, 'Other 4 duplicate joins must return 409');
    dupConflicts.forEach((r) => {
      assert.equal((r.body.error as { code: string }).code, 'DUPLICATE_ACTIVE_TICKET');
    });

    const q2AfterDup = await Queue.findById(q2Id);
    assert.equal(
      q2AfterDup?.currentTicketCounter,
      1,
      'Failed duplicate transactions must roll back ticket counter'
    );
    console.log('[verify:tickets] PASS: 5 simultaneous duplicate joins -> 1 created, 4 rejected (409), counter rolled back.');

    // TEST 3: Cancellation & dynamic position / wait estimation updates
    const t2Join = await requestJson(baseUrl, `/queues/${q2Id}/tickets`, {
      method: 'POST',
      token: customers[11].token,
    });
    assert.equal(t2Join.status, 201);
    const t2Id = (t2Join.body.data as { id: string }).id;

    // Customer 0 joins q2 as #3
    const t3Join = await requestJson(baseUrl, `/queues/${q2Id}/tickets`, {
      method: 'POST',
      token: customers[0].token,
    });
    assert.equal(t3Join.status, 201);
    const t3Data = t3Join.body.data as {
      id: string;
      peopleAhead: number;
      queuePosition: number;
      estimatedWaitSeconds: number;
      estimationSource: string;
    };
    assert.equal(t3Data.peopleAhead, 2);
    assert.equal(t3Data.queuePosition, 3);
    assert.equal(t3Data.estimatedWaitSeconds, 360); // 2 * 180s fallback
    assert.equal(t3Data.estimationSource, 'FALLBACK_DEFAULT');

    // Cross-customer cancel blocked (403)
    const crossCancel = await requestJson(baseUrl, `/tickets/${t2Id}/cancel`, {
      method: 'POST',
      token: customers[0].token,
    });
    assert.equal(crossCancel.status, 403);

    // Owner cancels t2 -> t3 peopleAhead drops from 2 to 1
    const cancelT2 = await requestJson(baseUrl, `/tickets/${t2Id}/cancel`, {
      method: 'POST',
      token: customers[11].token,
    });
    assert.equal(cancelT2.status, 200);
    assert.equal((cancelT2.body.data as { status: string }).status, 'CANCELLED');

    const t3AfterCancel = await requestJson(baseUrl, `/tickets/${t3Data.id}`, {
      token: customers[0].token,
    });
    assert.equal(t3AfterCancel.status, 200);
    assert.equal((t3AfterCancel.body.data as { peopleAhead: number }).peopleAhead, 1);
    assert.equal((t3AfterCancel.body.data as { estimatedWaitSeconds: number }).estimatedWaitSeconds, 180);

    // Cancelled customer can rejoin q2 cleanly
    const rejoinAfterCancel = await requestJson(baseUrl, `/queues/${q2Id}/tickets`, {
      method: 'POST',
      token: customers[11].token,
    });
    assert.equal(rejoinAfterCancel.status, 201);
    console.log('[verify:tickets] PASS: Cancellation, dynamic position/ETA drop, cross-customer guard, and rejoin verified.');

    // TEST 4: Simultaneous Call Next race (6 concurrent calls on q2 which has 3 waiting tickets)
    const callNextRace = await Promise.all(
      Array.from({ length: 6 }, () =>
        requestJson(baseUrl, `/queues/${q2Id}/call-next`, {
          method: 'POST',
          token: staff.token,
        })
      )
    );
    const claimedCalls = callNextRace.filter((r) => r.status === 200);
    const emptyCalls = callNextRace.filter((r) => r.status === 404);
    assert.equal(claimedCalls.length, 3, 'Exactly 3 waiting tickets must be claimed');
    assert.equal(emptyCalls.length, 3, 'Remaining 3 simultaneous Call Next calls must receive 404');

    const claimedIds = new Set(claimedCalls.map((r) => (r.body.data as { id: string }).id));
    assert.equal(claimedIds.size, 3, 'Claimed ticket IDs must all be distinct');
    const calledTickets = claimedCalls.map((r) => r.body.data as { id: string; ticketNumber: number });
    calledTickets.sort((a, b) => a.ticketNumber - b.ticketNumber);
    console.log('[verify:tickets] PASS: 6 simultaneous Call Next requests claimed 3 distinct tickets with zero double-calls.');

    // TEST 5: Single SERVING ticket per queue race (2 concurrent /serve calls on 2 CALLED tickets)
    const serveRace = await Promise.all([
      requestJson(baseUrl, `/tickets/${calledTickets[0].id}/serve`, {
        method: 'POST',
        token: staff.token,
      }),
      requestJson(baseUrl, `/tickets/${calledTickets[1].id}/serve`, {
        method: 'POST',
        token: staff.token,
      }),
    ]);
    const serveWinners = serveRace.filter((r) => r.status === 200);
    const serveConflicts = serveRace.filter((r) => r.status === 409);
    assert.equal(serveWinners.length, 1, 'Only 1 ticket may enter SERVING state per queue');
    assert.equal(serveConflicts.length, 1, 'Second concurrent serve must return 409');
    assert.equal(
      (serveConflicts[0].body.error as { code: string }).code,
      'QUEUE_ALREADY_SERVING'
    );
    const servingTicketId = (serveWinners[0].body.data as { id: string }).id;
    const waitingCalledId =
      servingTicketId === calledTickets[0].id ? calledTickets[1].id : calledTickets[0].id;
    console.log('[verify:tickets] PASS: Single SERVING ticket per queue enforced under concurrency.');

    // TEST 6: Invalid state transitions rejected (409)
    const q1WaitingTicketId = (concurrentJoins[0].body.data as { id: string }).id;
    const invalidTransitions = await Promise.all([
      // WAITING -> SERVING
      requestJson(baseUrl, `/tickets/${q1WaitingTicketId}/serve`, {
        method: 'POST',
        token: staff.token,
      }),
      // WAITING -> SERVED
      requestJson(baseUrl, `/tickets/${q1WaitingTicketId}/complete`, {
        method: 'POST',
        token: staff.token,
      }),
      // CALLED -> CANCELLED
      requestJson(baseUrl, `/tickets/${waitingCalledId}/cancel`, {
        method: 'POST',
        token: staff.token,
      }),
      // CALLED -> SERVED
      requestJson(baseUrl, `/tickets/${waitingCalledId}/complete`, {
        method: 'POST',
        token: staff.token,
      }),
      // SERVING -> SKIPPED
      requestJson(baseUrl, `/tickets/${servingTicketId}/skip`, {
        method: 'POST',
        token: staff.token,
      }),
      // SERVING -> NO_SHOW
      requestJson(baseUrl, `/tickets/${servingTicketId}/no-show`, {
        method: 'POST',
        token: staff.token,
      }),
      // SERVING -> CANCELLED
      requestJson(baseUrl, `/tickets/${servingTicketId}/cancel`, {
        method: 'POST',
        token: staff.token,
      }),
    ]);

    invalidTransitions.forEach((res) => {
      assert.equal(res.status, 409, `Expected 409 for invalid transition, got ${res.status}`);
      assert.equal((res.body.error as { code: string }).code, 'INVALID_TICKET_TRANSITION');
    });
    console.log('[verify:tickets] PASS: All 7 invalid state transitions rejected (409 INVALID_TICKET_TRANSITION).');

    // TEST 7: Complete SERVING -> SERVED, verify ServiceHistory & unlock next SERVING, plus SKIPPED & NO_SHOW
    const completeRes = await requestJson(baseUrl, `/tickets/${servingTicketId}/complete`, {
      method: 'POST',
      token: staff.token,
    });
    assert.equal(completeRes.status, 200);
    assert.equal((completeRes.body.data as { status: string }).status, 'SERVED');

    const historyDoc = await ServiceHistory.findOne({ ticketId: servingTicketId });
    assert.ok(historyDoc, 'ServiceHistory record must be created on SERVED');

    const nowCanServeNext = await requestJson(baseUrl, `/tickets/${waitingCalledId}/serve`, {
      method: 'POST',
      token: staff.token,
    });
    assert.equal(nowCanServeNext.status, 200);

    const skipRes = await requestJson(baseUrl, `/tickets/${calledTickets[2].id}/skip`, {
      method: 'POST',
      token: staff.token,
    });
    assert.equal(skipRes.status, 200);
    assert.equal((skipRes.body.data as { status: string }).status, 'SKIPPED');

    // Call next on q1 and mark NO_SHOW
    const q1Call = await requestJson(baseUrl, `/queues/${q1Id}/call-next`, {
      method: 'POST',
      token: staff.token,
    });
    assert.equal(q1Call.status, 200);
    const q1CalledId = (q1Call.body.data as { id: string }).id;

    const noShowRes = await requestJson(baseUrl, `/tickets/${q1CalledId}/no-show`, {
      method: 'POST',
      token: staff.token,
    });
    assert.equal(noShowRes.status, 200);
    assert.equal((noShowRes.body.data as { status: string }).status, 'NO_SHOW');
    console.log('[verify:tickets] PASS: SERVED (+ ServiceHistory), SKIPPED, and NO_SHOW lifecycles verified.');

    // TEST 8: Unassigned staff blocked & joining PAUSED queue blocked
    const unassignedCall = await requestJson(baseUrl, `/queues/${q1Id}/call-next`, {
      method: 'POST',
      token: unassignedStaff.token,
    });
    assert.equal(unassignedCall.status, 403);

    await requestJson(baseUrl, `/queues/${q2Id}/pause`, {
      method: 'POST',
      token: admin.token,
    });
    const joinPaused = await requestJson(baseUrl, `/queues/${q2Id}/tickets`, {
      method: 'POST',
      token: customers[11].token,
    });
    assert.equal(joinPaused.status, 409);
    assert.equal((joinPaused.body.error as { code: string }).code, 'QUEUE_NOT_OPEN');
    console.log('[verify:tickets] PASS: Unassigned staff (403) and PAUSED queue join (409) blocked.');

    console.log('[verify:tickets] ALL STAGE 6 TICKET ENGINE CHECKS PASSED.');
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    const cleanupTasks: Promise<unknown>[] = [];
    if (createdQueueIds.length > 0) {
      cleanupTasks.push(ServiceHistory.deleteMany({ queueId: { $in: createdQueueIds } }));
      cleanupTasks.push(QueueEvent.deleteMany({ queueId: { $in: createdQueueIds } }));
      cleanupTasks.push(Ticket.deleteMany({ queueId: { $in: createdQueueIds } }));
      cleanupTasks.push(Queue.deleteMany({ _id: { $in: createdQueueIds } }));
    }
    if (createdBusinessIds.length > 0) {
      cleanupTasks.push(BusinessStaff.deleteMany({ businessId: { $in: createdBusinessIds } }));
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

runTicketVerification().catch((err) => {
  console.error('[verify:tickets] FAILED:', err);
  process.exit(1);
});
