import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import {
  checkReplicaSetSupport,
  connectDatabase,
  disconnectDatabase,
} from '../config/database';
import { runInTransaction } from '../config/transaction';
import {
  Business,
  BusinessStaff,
  Queue,
  QueueEvent,
  ServiceHistory,
  Ticket,
  User,
  syncAllModelIndexes,
} from '../models';
import { queueEventRepository, ticketRepository } from '../repositories';
import { ticketNumberService } from '../services/ticketNumber.service';

const runVerification = async (): Promise<void> => {
  await connectDatabase();
  await syncAllModelIndexes();
  console.log('[verify:models] Synced indexes for all 7 Mongoose models.');

  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const createdIds = {
    userIds: [] as mongoose.Types.ObjectId[],
    businessIds: [] as mongoose.Types.ObjectId[],
    staffIds: [] as mongoose.Types.ObjectId[],
    queueIds: [] as mongoose.Types.ObjectId[],
    ticketIds: [] as mongoose.Types.ObjectId[],
    eventIds: [] as mongoose.Types.ObjectId[],
    historyIds: [] as mongoose.Types.ObjectId[],
  };

  try {
    // 1. Replica set verification
    const hasReplicaSet = await checkReplicaSetSupport();
    assert.equal(hasReplicaSet, true, 'Expected MongoDB deployment to support Replica Set transactions');
    console.log('[verify:models] PASS: MongoDB Replica Set support confirmed.');

    // 2. Create User documents (Admin, Staff, Customer)
    const admin = await User.create({
      name: 'Stage3 Verify Admin',
      email: `verify-admin-${suffix}@queueless.test`,
      password: 'hashed_password_example_123',
      role: 'ADMIN',
    });
    const staffUser = await User.create({
      name: 'Stage3 Verify Staff',
      email: `verify-staff-${suffix}@queueless.test`,
      password: 'hashed_password_example_123',
      role: 'STAFF',
    });
    const customer = await User.create({
      name: 'Stage3 Verify Customer',
      email: `verify-customer-${suffix}@queueless.test`,
      password: 'hashed_password_example_123',
      role: 'CUSTOMER',
    });
    createdIds.userIds.push(admin._id as mongoose.Types.ObjectId, staffUser._id as mongoose.Types.ObjectId, customer._id as mongoose.Types.ObjectId);

    const fetchedUser = await User.findById(admin._id);
    assert.ok(fetchedUser);
    assert.equal((fetchedUser as unknown as { password?: string }).password, undefined);
    console.log('[verify:models] PASS: User creation & password select:false projection.');

    // 3. Create Business, Queue, and BusinessStaff with references
    const business = await Business.create({
      name: `Verify Clinic ${suffix}`,
      description: 'Verification clinic record',
      address: '100 Verification Way',
      ownerId: admin._id,
      operatingHours: [{ dayOfWeek: 1, openTime: '08:00', closeTime: '17:00', isClosed: false }],
    });
    createdIds.businessIds.push(business._id as mongoose.Types.ObjectId);

    const queue = await Queue.create({
      businessId: business._id,
      name: `Triage Queue ${suffix}`,
      description: 'Verification triage queue',
      status: 'OPEN',
      averageServiceTime: 240,
    });
    createdIds.queueIds.push(queue._id as mongoose.Types.ObjectId);

    const businessStaff = await BusinessStaff.create({
      businessId: business._id,
      userId: staffUser._id,
      assignedQueues: [queue._id],
    });
    createdIds.staffIds.push(businessStaff._id as mongoose.Types.ObjectId);
    console.log('[verify:models] PASS: Business, Queue, and BusinessStaff created with refs.');

    // 4. Schema validation negative checks
    let validationRejected = false;
    try {
      await Ticket.create({
        queueId: queue._id,
        customerId: customer._id,
        ticketNumber: 1,
        status: 'INVALID_STATUS',
      });
    } catch (err) {
      if (err instanceof mongoose.Error.ValidationError) {
        validationRejected = true;
      }
    }
    assert.equal(validationRejected, true, 'Invalid ticket status must fail schema validation');
    console.log('[verify:models] PASS: Schema enum validation rejects invalid ticket status.');

    // 5. Atomic ticket counter concurrency test
    const allocatedNumbers = await Promise.all(
      Array.from({ length: 5 }, () =>
        ticketNumberService.allocateNextTicketNumber(String(queue._id))
      )
    );
    const sortedNumbers = [...allocatedNumbers].sort((a, b) => a - b);
    assert.deepEqual(sortedNumbers, [1, 2, 3, 4, 5]);
    console.log('[verify:models] PASS: 5 concurrent atomic counter increments produced [1,2,3,4,5].');

    // 6. Partial unique active-ticket index verification
    const firstTicket = await Ticket.create({
      queueId: queue._id,
      customerId: customer._id,
      ticketNumber: allocatedNumbers[0],
      status: 'WAITING',
    });
    createdIds.ticketIds.push(firstTicket._id as mongoose.Types.ObjectId);

    let duplicateActiveRejected = false;
    try {
      await Ticket.create({
        queueId: queue._id,
        customerId: customer._id,
        ticketNumber: allocatedNumbers[1],
        status: 'CALLED',
      });
    } catch (err) {
      if (typeof err === 'object' && err !== null && 'code' in err && (err as { code: number }).code === 11000) {
        duplicateActiveRejected = true;
      }
    }
    assert.equal(
      duplicateActiveRejected,
      true,
      'Partial unique index must reject second active ticket for same customer in same queue'
    );
    console.log('[verify:models] PASS: Partial unique index blocked duplicate active customer ticket (11000).');

    // Transition first ticket to SERVED, then verify customer can rejoin with a new ticket
    const servedTicket = await ticketRepository.transitionStatusAtomic(
      String(firstTicket._id),
      ['WAITING', 'CALLED', 'SERVING'],
      { $set: { status: 'SERVED', servedAt: new Date() } }
    );
    assert.equal(servedTicket?.status, 'SERVED');

    const secondTicket = await Ticket.create({
      queueId: queue._id,
      customerId: customer._id,
      ticketNumber: allocatedNumbers[2],
      status: 'WAITING',
    });
    createdIds.ticketIds.push(secondTicket._id as mongoose.Types.ObjectId);
    console.log('[verify:models] PASS: Customer allowed to rejoin queue after previous ticket became SERVED.');

    // 7. Multi-document transaction commit & rollback verification
    await runInTransaction(async (session) => {
      const event = await queueEventRepository.recordEvent(
        {
          queueId: queue._id as mongoose.Types.ObjectId,
          ticketId: firstTicket._id as mongoose.Types.ObjectId,
          eventType: 'TICKET_SERVED',
          performedBy: staffUser._id as mongoose.Types.ObjectId,
          metadata: { counter: 'Counter 1' },
        },
        session
      );
      createdIds.eventIds.push(event._id as mongoose.Types.ObjectId);

      const [history] = await ServiceHistory.create(
        [
          {
            queueId: queue._id,
            ticketId: firstTicket._id,
            waitingDuration: 180,
            serviceDuration: 220,
          },
        ],
        { session }
      );
      createdIds.historyIds.push(history._id as mongoose.Types.ObjectId);
    });

    const populatedHistory = await ServiceHistory.findOne({ ticketId: firstTicket._id })
      .populate('queueId', 'name')
      .populate('ticketId', 'ticketNumber status');
    assert.ok(populatedHistory);
    console.log('[verify:models] PASS: Multi-document transaction committed QueueEvent + ServiceHistory.');

    // Verify rollback on error inside transaction
    let rollbackConfirmed = false;
    try {
      await runInTransaction(async (session) => {
        await queueEventRepository.recordEvent(
          {
            queueId: queue._id as mongoose.Types.ObjectId,
            ticketId: secondTicket._id as mongoose.Types.ObjectId,
            eventType: 'TICKET_JOINED',
            performedBy: customer._id as mongoose.Types.ObjectId,
            metadata: { shouldRollback: true },
          },
          session
        );
        throw new Error('Intentional rollback test');
      });
    } catch {
      const rolledBackEvent = await QueueEvent.findOne({
        ticketId: secondTicket._id,
        eventType: 'TICKET_JOINED',
      });
      rollbackConfirmed = rolledBackEvent === null;
    }
    assert.equal(rollbackConfirmed, true, 'Transaction rollback must discard uncommitted QueueEvent');
    console.log('[verify:models] PASS: Multi-document transaction rollback verified.');

    console.log('[verify:models] ALL STAGE 3 DATABASE CHECKS PASSED.');
  } finally {
    const cleanupTasks: Promise<unknown>[] = [];
    if (createdIds.historyIds.length > 0) {
      cleanupTasks.push(ServiceHistory.deleteMany({ _id: { $in: createdIds.historyIds } }));
    }
    if (createdIds.eventIds.length > 0) {
      cleanupTasks.push(QueueEvent.deleteMany({ _id: { $in: createdIds.eventIds } }));
    }
    if (createdIds.ticketIds.length > 0) {
      cleanupTasks.push(Ticket.deleteMany({ _id: { $in: createdIds.ticketIds } }));
    }
    if (createdIds.staffIds.length > 0) {
      cleanupTasks.push(BusinessStaff.deleteMany({ _id: { $in: createdIds.staffIds } }));
    }
    if (createdIds.queueIds.length > 0) {
      cleanupTasks.push(Queue.deleteMany({ _id: { $in: createdIds.queueIds } }));
    }
    if (createdIds.businessIds.length > 0) {
      cleanupTasks.push(Business.deleteMany({ _id: { $in: createdIds.businessIds } }));
    }
    if (createdIds.userIds.length > 0) {
      cleanupTasks.push(User.deleteMany({ _id: { $in: createdIds.userIds } }));
    }
    await Promise.all(cleanupTasks);
    await disconnectDatabase();
  }
};

runVerification().catch((err) => {
  console.error('[verify:models] FAILED:', err);
  process.exit(1);
});
