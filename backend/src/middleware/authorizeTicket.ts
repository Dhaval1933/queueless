import { NextFunction, Request, Response } from 'express';
import mongoose from 'mongoose';
import {
  businessRepository,
  businessStaffRepository,
  queueRepository,
  ticketRepository,
} from '../repositories';
import { AppError } from './errorHandler';

export interface AuthorizeTicketOptions {
  allowCustomerOwner?: boolean;
}

/**
 * Enforces ticket-level authorization:
 * - CUSTOMER (when `allowCustomerOwner` is true): must own `ticket.customerId`.
 * - ADMIN: must own the Business containing `ticket.queueId`.
 * - STAFF: must be assigned to `ticket.queueId` in `BusinessStaff.assignedQueues`.
 */
export const authorizeTicketAccess = (options: AuthorizeTicketOptions = {}) => {
  const allowCustomerOwner = options.allowCustomerOwner ?? false;

  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.user) {
        next(new AppError('Authentication required', 401, 'UNAUTHENTICATED'));
        return;
      }

      const rawTicketId = req.params.ticketId;
      const ticketId = Array.isArray(rawTicketId) ? rawTicketId[0] : rawTicketId;
      if (!ticketId || !mongoose.Types.ObjectId.isValid(ticketId)) {
        next(new AppError('Invalid ticket identifier "ticketId"', 400, 'INVALID_IDENTIFIER'));
        return;
      }

      const ticket = await ticketRepository.findById(ticketId);
      if (!ticket) {
        next(new AppError('Ticket not found', 404, 'NOT_FOUND'));
        return;
      }

      if (req.user.role === 'CUSTOMER') {
        if (!allowCustomerOwner || String(ticket.customerId) !== req.user.id) {
          next(new AppError('You do not have permission to access this ticket', 403, 'FORBIDDEN'));
          return;
        }
        next();
        return;
      }

      const queueId = String(ticket.queueId);
      const queue = await queueRepository.findById(queueId);
      if (!queue) {
        next(new AppError('Queue not found', 404, 'NOT_FOUND'));
        return;
      }

      const businessId = String(queue.businessId);
      const business = await businessRepository.findById(businessId);
      if (!business) {
        next(new AppError('Business not found', 404, 'NOT_FOUND'));
        return;
      }

      if (req.user.role === 'ADMIN') {
        if (String(business.ownerId) !== req.user.id) {
          next(
            new AppError(
              'You do not have permission to manage tickets for another business',
              403,
              'CROSS_BUSINESS_FORBIDDEN'
            )
          );
          return;
        }
        req.queueAccess = { queueId, businessId, isOwner: true };
        next();
        return;
      }

      if (req.user.role === 'STAFF') {
        const staffRecord = await businessStaffRepository.findByBusinessAndUser(
          businessId,
          req.user.id
        );
        const isAssigned = Boolean(
          staffRecord &&
            staffRecord.assignedQueues.some((assignedId) => String(assignedId) === queueId)
        );
        if (!isAssigned) {
          next(
            new AppError(
              'You are not assigned to manage tickets in this queue',
              403,
              'QUEUE_ACCESS_FORBIDDEN'
            )
          );
          return;
        }
        req.queueAccess = { queueId, businessId, isOwner: false };
        next();
        return;
      }

      next(new AppError('Access denied', 403, 'FORBIDDEN'));
    } catch (err) {
      next(err);
    }
  };
};
