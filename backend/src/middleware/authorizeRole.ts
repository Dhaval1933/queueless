import { NextFunction, Request, Response } from 'express';
import type { UserRole } from '../constants/enums';
import { AppError } from './errorHandler';

export const authorizeRoles = (...allowedRoles: UserRole[]) => {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new AppError('Authentication required', 401, 'UNAUTHENTICATED'));
      return;
    }

    if (!allowedRoles.includes(req.user.role)) {
      next(
        new AppError(
          `Access denied for role ${req.user.role}`,
          403,
          'FORBIDDEN'
        )
      );
      return;
    }

    next();
  };
};
