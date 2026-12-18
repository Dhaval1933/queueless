import { NextFunction, Request, Response } from 'express';
import mongoose from 'mongoose';
import { businessRepository, businessStaffRepository } from '../repositories';
import { AppError } from './errorHandler';

export interface AuthorizeBusinessOptions {
  paramName?: string;
  requireOwner?: boolean;
}

/**
 * Prevents users from accessing or mutating another business's resources.
 * - ADMIN must be the Business owner (`ownerId === req.user.id`).
 * - STAFF must belong to BusinessStaff for that `businessId` (unless `requireOwner` is true).
 * - CUSTOMER is always denied business-management access.
 */
export const authorizeBusinessAccess = (options: AuthorizeBusinessOptions = {}) => {
  const paramName = options.paramName ?? 'businessId';
  const requireOwner = options.requireOwner ?? false;

  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.user) {
        next(new AppError('Authentication required', 401, 'UNAUTHENTICATED'));
        return;
      }

      const rawBusinessId = req.params[paramName];
      const businessId = Array.isArray(rawBusinessId) ? rawBusinessId[0] : rawBusinessId;
      if (!businessId || !mongoose.Types.ObjectId.isValid(businessId)) {
        next(new AppError(`Invalid business identifier "${paramName}"`, 400, 'INVALID_IDENTIFIER'));
        return;
      }

      const business = await businessRepository.findById(businessId);
      if (!business) {
        next(new AppError('Business not found', 404, 'NOT_FOUND'));
        return;
      }

      if (req.user.role === 'ADMIN') {
        if (String(business.ownerId) !== req.user.id) {
          next(
            new AppError(
              'You do not have permission to access another business',
              403,
              'CROSS_BUSINESS_FORBIDDEN'
            )
          );
          return;
        }
        req.businessAccess = {
          businessId,
          isOwner: true,
          assignedQueues: [],
        };
        next();
        return;
      }

      if (req.user.role === 'STAFF' && !requireOwner) {
        const staffRecord = await businessStaffRepository.findByBusinessAndUser(
          businessId,
          req.user.id
        );
        if (!staffRecord) {
          next(
            new AppError(
              'You are not assigned to this business',
              403,
              'CROSS_BUSINESS_FORBIDDEN'
            )
          );
          return;
        }
        req.businessAccess = {
          businessId,
          isOwner: false,
          assignedQueues: staffRecord.assignedQueues.map((q) => String(q)),
        };
        next();
        return;
      }

      next(
        new AppError(
          'You do not have permission to access this business resource',
          403,
          'CROSS_BUSINESS_FORBIDDEN'
        )
      );
    } catch (err) {
      next(err);
    }
  };
};
