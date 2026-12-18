import { NextFunction, Request, Response } from 'express';
import mongoose from 'mongoose';
import { businessRepository, businessStaffRepository, queueRepository } from '../repositories';
import { AppError } from './errorHandler';

export interface AuthorizeQueueOptions {
  paramName?: string;
  requireAdmin?: boolean;
}

/**
 * Enforces queue-level authorization:
 * - ADMIN must own the Business that contains the Queue.
 * - STAFF (unless `requireAdmin` is true) must be assigned to the specific `queueId` in `BusinessStaff.assignedQueues`.
 * - CUSTOMER is denied management access.
 */
export const authorizeQueueAccess = (options: AuthorizeQueueOptions = {}) => {
  const paramName = options.paramName ?? 'queueId';
  const requireAdmin = options.requireAdmin ?? false;

  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.user) {
        next(new AppError('Authentication required', 401, 'UNAUTHENTICATED'));
        return;
      }

      const rawQueueId = req.params[paramName];
      const queueId = Array.isArray(rawQueueId) ? rawQueueId[0] : rawQueueId;
      if (!queueId || !mongoose.Types.ObjectId.isValid(queueId)) {
        next(new AppError(`Invalid queue identifier "${paramName}"`, 400, 'INVALID_IDENTIFIER'));
        return;
      }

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
              'You do not have permission to manage queues for another business',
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

      if (req.user.role === 'STAFF' && !requireAdmin) {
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
              'You are not assigned to manage this queue',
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

      next(
        new AppError(
          'You do not have permission to manage this queue',
          403,
          'QUEUE_ACCESS_FORBIDDEN'
        )
      );
    } catch (err) {
      next(err);
    }
  };
};
