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

const runVerification = async (): Promise<void> => {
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
    // Register Admin A, Admin B, Staff A, Customer C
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

    const adminA = await registerUser('Admin A', `bq-admin-a-${suffix}@queueless.test`, 'ADMIN');
    const adminB = await registerUser('Admin B', `bq-admin-b-${suffix}@queueless.test`, 'ADMIN');
    const staffA = await registerUser('Staff A', `bq-staff-a-${suffix}@queueless.test`, 'STAFF');
    const customer = await registerUser('Customer C', `bq-cust-${suffix}@queueless.test`, 'CUSTOMER');

    // 1. Customer cannot create business
    const custBizAttempt = await requestJson(baseUrl, '/businesses', {
      method: 'POST',
      token: customer.token,
      body: { name: 'Unauthorized Biz', address: '123 Fake St' },
    });
    assert.equal(custBizAttempt.status, 403);

    // 2. Admin A creates Business A, Admin B creates Business B
    const createBizA = await requestJson(baseUrl, '/businesses', {
      method: 'POST',
      token: adminA.token,
      body: {
        name: `Clinic Alpha ${suffix}`,
        description: 'Primary care clinic',
        address: '100 Alpha Ave',
      },
    });
    assert.equal(createBizA.status, 201);
    const bizA = createBizA.body.data as { id: string; name: string };
    createdBusinessIds.push(new mongoose.Types.ObjectId(bizA.id));

    const createBizB = await requestJson(baseUrl, '/businesses', {
      method: 'POST',
      token: adminB.token,
      body: {
        name: `Bank Beta ${suffix}`,
        address: '200 Beta Blvd',
      },
    });
    assert.equal(createBizB.status, 201);
    const bizB = createBizB.body.data as { id: string };
    createdBusinessIds.push(new mongoose.Types.ObjectId(bizB.id));
    console.log('[verify:business-queue] PASS: Businesses created by respective admins.');

    // 3. View & update Business A + operating hours validation
    const getBizA = await requestJson(baseUrl, `/businesses/${bizA.id}`);
    assert.equal(getBizA.status, 200);

    const updateBizA = await requestJson(baseUrl, `/businesses/${bizA.id}`, {
      method: 'PATCH',
      token: adminA.token,
      body: { description: 'Updated primary care clinic' },
    });
    assert.equal(updateBizA.status, 200);
    assert.equal(
      (updateBizA.body.data as { description: string }).description,
      'Updated primary care clinic'
    );

    const badHours = await requestJson(baseUrl, `/businesses/${bizA.id}/operating-hours`, {
      method: 'PUT',
      token: adminA.token,
      body: {
        operatingHours: [{ dayOfWeek: 1, openTime: '18:00', closeTime: '09:00', isClosed: false }],
      },
    });
    assert.equal(badHours.status, 400);

    const goodHours = await requestJson(baseUrl, `/businesses/${bizA.id}/operating-hours`, {
      method: 'PUT',
      token: adminA.token,
      body: {
        operatingHours: [
          { dayOfWeek: 1, openTime: '08:00', closeTime: '17:00', isClosed: false },
          { dayOfWeek: 0, openTime: '09:00', closeTime: '17:00', isClosed: true },
        ],
      },
    });
    assert.equal(goodHours.status, 200);
    console.log('[verify:business-queue] PASS: Business details & operating hours updated and validated.');

    // 4. Unauthorized cross-business access blocked
    const crossUpdate = await requestJson(baseUrl, `/businesses/${bizB.id}`, {
      method: 'PATCH',
      token: adminA.token,
      body: { name: 'Hijacked Name' },
    });
    assert.equal(crossUpdate.status, 403);
    assert.equal((crossUpdate.body.error as { code: string }).code, 'CROSS_BUSINESS_FORBIDDEN');

    const crossQueueCreate = await requestJson(baseUrl, `/businesses/${bizB.id}/queues`, {
      method: 'POST',
      token: adminA.token,
      body: { name: 'Hijacked Queue', averageServiceTime: 300 },
    });
    assert.equal(crossQueueCreate.status, 403);
    console.log('[verify:business-queue] PASS: Cross-business management attempts blocked (403).');

    // 5. Queue creation, update, pause, resume, close, activate
    const createQ1 = await requestJson(baseUrl, `/businesses/${bizA.id}/queues`, {
      method: 'POST',
      token: adminA.token,
      body: { name: 'Triage Line', description: 'Walk-in triage', averageServiceTime: 240, status: 'OPEN' },
    });
    assert.equal(createQ1.status, 201);
    const q1 = createQ1.body.data as { _id: string; status: string; averageServiceTime: number };
    createdQueueIds.push(new mongoose.Types.ObjectId(q1._id));

    const createQ2 = await requestJson(baseUrl, `/businesses/${bizA.id}/queues`, {
      method: 'POST',
      token: adminA.token,
      body: { name: 'Lab Desk', averageServiceTime: 180, status: 'CLOSED' },
    });
    assert.equal(createQ2.status, 201);
    const q2 = createQ2.body.data as { _id: string; status: string };
    createdQueueIds.push(new mongoose.Types.ObjectId(q2._id));

    const createBizBQueue = await requestJson(baseUrl, `/businesses/${bizB.id}/queues`, {
      method: 'POST',
      token: adminB.token,
      body: { name: 'Beta Teller', averageServiceTime: 200, status: 'OPEN' },
    });
    assert.equal(createBizBQueue.status, 201);
    const qBeta = createBizBQueue.body.data as { _id: string };
    createdQueueIds.push(new mongoose.Types.ObjectId(qBeta._id));

    // Update duration
    const updatedQ1 = await requestJson(baseUrl, `/queues/${q1._id}`, {
      method: 'PATCH',
      token: adminA.token,
      body: { averageServiceTime: 360 },
    });
    assert.equal(updatedQ1.status, 200);
    assert.equal((updatedQ1.body.data as { averageServiceTime: number }).averageServiceTime, 360);

    // Pause -> double pause (409) -> Resume -> Close -> pause closed (409) -> Activate
    const paused = await requestJson(baseUrl, `/queues/${q1._id}/pause`, {
      method: 'POST',
      token: adminA.token,
    });
    assert.equal(paused.status, 200);
    assert.equal((paused.body.data as { status: string }).status, 'PAUSED');

    const doublePause = await requestJson(baseUrl, `/queues/${q1._id}/pause`, {
      method: 'POST',
      token: adminA.token,
    });
    assert.equal(doublePause.status, 409);

    const resumed = await requestJson(baseUrl, `/queues/${q1._id}/resume`, {
      method: 'POST',
      token: adminA.token,
    });
    assert.equal(resumed.status, 200);
    assert.equal((resumed.body.data as { status: string }).status, 'OPEN');

    const closed = await requestJson(baseUrl, `/queues/${q1._id}/close`, {
      method: 'POST',
      token: adminA.token,
    });
    assert.equal(closed.status, 200);
    assert.equal((closed.body.data as { status: string }).status, 'CLOSED');

    const pauseClosed = await requestJson(baseUrl, `/queues/${q1._id}/pause`, {
      method: 'POST',
      token: adminA.token,
    });
    assert.equal(pauseClosed.status, 409);

    const activated = await requestJson(baseUrl, `/queues/${q1._id}/activate`, {
      method: 'POST',
      token: adminA.token,
    });
    assert.equal(activated.status, 200);
    assert.equal((activated.body.data as { status: string }).status, 'OPEN');

    const activeList = await requestJson(baseUrl, `/queues/active?businessId=${bizA.id}`);
    assert.equal(activeList.status, 200);
    const activeIds = (activeList.body.data as Array<{ _id: string }>).map((q) => q._id);
    assert.deepEqual(activeIds, [q1._id]);
    console.log('[verify:business-queue] PASS: Queue create, update, pause, resume, close, activate verified.');

    // 6. Staff assignment & queue-scoped authorization
    const nonStaffAdd = await requestJson(baseUrl, `/businesses/${bizA.id}/staff`, {
      method: 'POST',
      token: adminA.token,
      body: { email: customer.email, assignedQueues: [q1._id] },
    });
    assert.equal(nonStaffAdd.status, 400);

    const crossQueueAssign = await requestJson(baseUrl, `/businesses/${bizA.id}/staff`, {
      method: 'POST',
      token: adminA.token,
      body: { email: staffA.email, assignedQueues: [qBeta._id] },
    });
    assert.equal(crossQueueAssign.status, 400);

    const addStaffRes = await requestJson(baseUrl, `/businesses/${bizA.id}/staff`, {
      method: 'POST',
      token: adminA.token,
      body: { email: staffA.email, assignedQueues: [q1._id] },
    });
    assert.equal(addStaffRes.status, 201);
    const staffRecord = addStaffRes.body.data as { _id: string };

    // Staff A sees only q1 in /queues/assigned
    const staffAssigned = await requestJson(baseUrl, '/queues/assigned', {
      token: staffA.token,
    });
    assert.equal(staffAssigned.status, 200);
    const staffQueueIds = (staffAssigned.body.data as Array<{ _id: string }>).map((q) => q._id);
    assert.deepEqual(staffQueueIds, [q1._id]);

    // Staff A can pause/resume q1, but is blocked from unassigned q2 & cross-business qBeta
    const staffPauseQ1 = await requestJson(baseUrl, `/queues/${q1._id}/pause`, {
      method: 'POST',
      token: staffA.token,
    });
    assert.equal(staffPauseQ1.status, 200);

    const staffResumeQ1 = await requestJson(baseUrl, `/queues/${q1._id}/resume`, {
      method: 'POST',
      token: staffA.token,
    });
    assert.equal(staffResumeQ1.status, 200);

    const staffUnassignedQ2 = await requestJson(baseUrl, `/queues/${q2._id}/activate`, {
      method: 'POST',
      token: staffA.token,
    });
    assert.equal(staffUnassignedQ2.status, 403);
    assert.equal((staffUnassignedQ2.body.error as { code: string }).code, 'QUEUE_ACCESS_FORBIDDEN');

    const staffCrossBizQ = await requestJson(baseUrl, `/queues/${qBeta._id}/pause`, {
      method: 'POST',
      token: staffA.token,
    });
    assert.equal(staffCrossBizQ.status, 403);

    // Admin A assigns q2 to Staff A -> now Staff A can activate q2
    const reassign = await requestJson(
      baseUrl,
      `/businesses/${bizA.id}/staff/${staffRecord._id}/queues`,
      {
        method: 'PATCH',
        token: adminA.token,
        body: { assignedQueues: [q1._id, q2._id] },
      }
    );
    assert.equal(reassign.status, 200);

    const staffActivateQ2 = await requestJson(baseUrl, `/queues/${q2._id}/activate`, {
      method: 'POST',
      token: staffA.token,
    });
    assert.equal(staffActivateQ2.status, 200);

    // Admin A removes Staff A -> Staff A loses q1 access immediately
    const removeStaff = await requestJson(
      baseUrl,
      `/businesses/${bizA.id}/staff/${staffRecord._id}`,
      {
        method: 'DELETE',
        token: adminA.token,
      }
    );
    assert.equal(removeStaff.status, 200);

    const postRemovalAccess = await requestJson(baseUrl, `/queues/${q1._id}/manage`, {
      token: staffA.token,
    });
    assert.equal(postRemovalAccess.status, 403);
    console.log('[verify:business-queue] PASS: Staff assignment, queue isolation, and removal verified.');

    console.log('[verify:business-queue] ALL STAGE 5 CHECKS PASSED.');
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    const cleanupTasks: Promise<unknown>[] = [];
    if (createdQueueIds.length > 0) {
      cleanupTasks.push(QueueEvent.deleteMany({ queueId: { $in: createdQueueIds } }));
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

runVerification().catch((err) => {
  console.error('[verify:business-queue] FAILED:', err);
  process.exit(1);
});
