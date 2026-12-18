import { getSocketServerOrNull } from '../config/socket';
import { Queue, Ticket } from '../models';
import { ticketRepository } from '../repositories';
import type { TicketDetailDto } from '../services/ticket.service';
import { waitTimeService } from '../services/waitTime.service';
import {
  getBusinessRoom,
  getQueueCustomerRoom,
  getQueueStaffRoom,
  getUserRoom,
} from './rooms';
import type {
  PersonalTicketEventPayload,
  SanitizedQueueUpdatePayload,
  SanitizedTicketEventPayload,
  StaffTicketEventPayload,
  TicketRealtimeEvent,
} from './types';

/**
 * Builds a PII-free queue status & estimated wait snapshot suitable for
 * both customer and staff Socket.IO rooms.
 */
export async function buildSanitizedQueueSnapshot(
  queueId: string
): Promise<SanitizedQueueUpdatePayload | null> {
  const queue = await Queue.findById(queueId).exec();
  if (!queue) {
    return null;
  }

  const [waitingCount, inProgressCount, nowServing, duration] = await Promise.all([
    Ticket.countDocuments({ queueId, status: 'WAITING' }).exec(),
    ticketRepository.countActiveInProgress(queueId),
    ticketRepository.findCurrentlyServing(queueId),
    waitTimeService.getEffectiveServiceDuration(queueId, queue.averageServiceTime),
  ]);

  const aheadForNewJoin = waitingCount + inProgressCount;

  return {
    queueId: String(queue._id),
    businessId: String(queue.businessId),
    publicCode: queue.publicCode,
    name: queue.name,
    status: queue.status,
    waitingCount,
    nowServingTicketNumber: nowServing ? nowServing.ticketNumber : null,
    effectiveServiceTimeSec: duration.serviceTimeSec,
    estimatedWaitSeconds: aheadForNewJoin * duration.serviceTimeSec,
    estimationSource: duration.source,
    serverTimestamp: new Date().toISOString(),
  };
}

/**
 * Broadcasts `queue_updated` to authorized customer, staff, and business rooms.
 * Safe no-op if Socket.IO is not initialized. Must only be called AFTER DB commit.
 */
export async function emitQueueUpdated(queueId: string): Promise<void> {
  const io = getSocketServerOrNull();
  if (!io) return;

  try {
    const snapshot = await buildSanitizedQueueSnapshot(queueId);
    if (!snapshot) return;

    io.to(getQueueCustomerRoom(queueId))
      .to(getQueueStaffRoom(queueId))
      .to(getBusinessRoom(snapshot.businessId))
      .emit('queue_updated', snapshot);
  } catch (err) {
    console.error('[socket:emitter] Failed to emit queue_updated:', err);
  }
}

function toSanitizedTicketPayload(
  ticket: TicketDetailDto,
  serverTimestamp: string
): SanitizedTicketEventPayload {
  return {
    id: ticket.id,
    queueId: ticket.queueId,
    queuePublicCode: ticket.queuePublicCode,
    ticketNumber: ticket.ticketNumber,
    status: ticket.status,
    nowServingTicketNumber: ticket.nowServingTicketNumber,
    serverTimestamp,
  };
}

function toPersonalTicketPayload(
  ticket: TicketDetailDto,
  serverTimestamp: string
): PersonalTicketEventPayload {
  return {
    ...toSanitizedTicketPayload(ticket, serverTimestamp),
    queuePosition: ticket.queuePosition,
    peopleAhead: ticket.peopleAhead,
    estimatedWaitSeconds: ticket.estimatedWaitSeconds,
  };
}

function toStaffTicketPayload(
  ticket: TicketDetailDto,
  serverTimestamp: string
): StaffTicketEventPayload {
  return {
    ...toSanitizedTicketPayload(ticket, serverTimestamp),
    customerName: ticket.customerName,
    calledAt: ticket.calledAt ? new Date(ticket.calledAt).toISOString() : null,
    servingStartedAt: ticket.servingStartedAt
      ? new Date(ticket.servingStartedAt).toISOString()
      : null,
    servedAt: ticket.servedAt ? new Date(ticket.servedAt).toISOString() : null,
    queuePosition: ticket.queuePosition,
    peopleAhead: ticket.peopleAhead,
    estimatedWaitSeconds: ticket.estimatedWaitSeconds,
  };
}

/**
 * Emits a post-commit ticket lifecycle event to:
 * 1. `queue:<id>:customer` (strictly stripped of customer PII)
 * 2. `queue:<id>:staff` and `business:<id>` (authorized operational payload)
 * 3. `user:<customerId>` (personal live ticket status updates)
 * Followed by `queue_updated` so every subscriber recalculates positions/ETAs.
 */
export async function emitTicketEvent(
  eventName: TicketRealtimeEvent,
  ticket: TicketDetailDto
): Promise<void> {
  const io = getSocketServerOrNull();
  if (!io) return;

  try {
    const serverTimestamp = new Date().toISOString();
    const customerRoomPayload = toSanitizedTicketPayload(ticket, serverTimestamp);
    const personalPayload = toPersonalTicketPayload(ticket, serverTimestamp);
    const staffPayload = toStaffTicketPayload(ticket, serverTimestamp);

    io.to(getQueueCustomerRoom(ticket.queueId)).emit(eventName, customerRoomPayload);
    io.to(getQueueStaffRoom(ticket.queueId))
      .to(getBusinessRoom(ticket.businessId))
      .emit(eventName, staffPayload);
    io.to(getUserRoom(ticket.customerId)).emit(eventName, personalPayload);

    await emitQueueUpdated(ticket.queueId);
  } catch (err) {
    console.error(`[socket:emitter] Failed to emit ${eventName}:`, err);
  }
}
