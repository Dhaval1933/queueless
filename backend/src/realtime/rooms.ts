import mongoose from 'mongoose';
import { Ticket } from '../models';
import { businessRepository, businessStaffRepository, queueRepository } from '../repositories';
import type { QueueChannel, SocketUser } from './types';

export const getQueueCustomerRoom = (queueId: string): string => `queue:${queueId}:customer`;
export const getQueueStaffRoom = (queueId: string): string => `queue:${queueId}:staff`;
export const getBusinessRoom = (businessId: string): string => `business:${businessId}`;
export const getUserRoom = (userId: string): string => `user:${userId}`;

export type RoomAuthorizationResult =
  | {
      ok: true;
      channel: QueueChannel;
      room: string;
      businessId: string;
    }
  | {
      ok: false;
      code: string;
      message: string;
    };

/**
 * Enforces strict server-side room authorization matching REST middleware rules:
 * - ADMIN must own the queue's business -> `queue:<id>:staff`
 * - STAFF must be explicitly assigned to `queueId` in `BusinessStaff` -> `queue:<id>:staff`
 * - CUSTOMER may only join `queue:<id>:customer` if the queue is OPEN or they hold/held a ticket there
 */
export async function authorizeQueueRoomJoin(
  user: SocketUser,
  queueId: string
): Promise<RoomAuthorizationResult> {
  if (!queueId || !mongoose.Types.ObjectId.isValid(queueId)) {
    return {
      ok: false,
      code: 'INVALID_IDENTIFIER',
      message: 'Invalid queue identifier',
    };
  }

  const queue = await queueRepository.findById(queueId);
  if (!queue) {
    return {
      ok: false,
      code: 'NOT_FOUND',
      message: 'Queue not found',
    };
  }

  const businessId = String(queue.businessId);
  const business = await businessRepository.findById(businessId);
  if (!business) {
    return {
      ok: false,
      code: 'NOT_FOUND',
      message: 'Business not found',
    };
  }

  if (user.role === 'ADMIN') {
    if (String(business.ownerId) !== user.id) {
      return {
        ok: false,
        code: 'CROSS_BUSINESS_FORBIDDEN',
        message: 'You do not have permission to subscribe to another business queue',
      };
    }
    return {
      ok: true,
      channel: 'staff',
      room: getQueueStaffRoom(queueId),
      businessId,
    };
  }

  if (user.role === 'STAFF') {
    const staffRecord = await businessStaffRepository.findByBusinessAndUser(businessId, user.id);
    const isAssigned = Boolean(
      staffRecord && staffRecord.assignedQueues.some((assignedId) => String(assignedId) === queueId)
    );
    if (!isAssigned) {
      return {
        ok: false,
        code: 'QUEUE_ACCESS_FORBIDDEN',
        message: 'You are not assigned to manage this queue',
      };
    }
    return {
      ok: true,
      channel: 'staff',
      room: getQueueStaffRoom(queueId),
      businessId,
    };
  }

  // CUSTOMER role: only authorized for sanitized customer channel if queue is OPEN or customer has a ticket
  if (queue.status === 'OPEN') {
    return {
      ok: true,
      channel: 'customer',
      room: getQueueCustomerRoom(queueId),
      businessId,
    };
  }

  const hasCustomerTicket = Boolean(
    await Ticket.exists({ queueId, customerId: user.id }).exec()
  );
  if (!hasCustomerTicket) {
    return {
      ok: false,
      code: 'QUEUE_ACCESS_FORBIDDEN',
      message: 'Queue is not open for public subscription',
    };
  }

  return {
    ok: true,
    channel: 'customer',
    room: getQueueCustomerRoom(queueId),
    businessId,
  };
}

export async function getAuthorizedBusinessRoomsForUser(user: SocketUser): Promise<string[]> {
  if (user.role === 'ADMIN') {
    const owned = await businessRepository.findByOwnerId(user.id);
    return owned.map((b) => getBusinessRoom(String(b._id)));
  }

  if (user.role === 'STAFF') {
    const memberships = await businessStaffRepository.findByUserId(user.id);
    const businessIds = Array.from(new Set(memberships.map((m) => String(m.businessId))));
    return businessIds.map((businessId) => getBusinessRoom(businessId));
  }

  return [];
}
