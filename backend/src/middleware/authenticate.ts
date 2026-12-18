import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { USER_ROLES } from '../constants/enums';
import { verifyAccessToken } from '../utils/jwt';
import { AppError } from './errorHandler';

export const authenticate = (req: Request, _res: Response, next: NextFunction): void => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    next(new AppError('Authentication token is required', 401, 'UNAUTHENTICATED'));
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    next(new AppError('Authentication token is required', 401, 'UNAUTHENTICATED'));
    return;
  }

  try {
    const payload = verifyAccessToken(token);
    if (!payload.sub || !payload.email || !USER_ROLES.includes(payload.role)) {
      next(new AppError('Invalid authentication token payload', 401, 'INVALID_TOKEN'));
      return;
    }

    req.user = {
      id: payload.sub,
      email: payload.email,
      role: payload.role,
    };
    next();
  } catch (err) {
    if (err instanceof jwt.TokenExpiredError) {
      next(new AppError('Authentication token has expired', 401, 'TOKEN_EXPIRED'));
      return;
    }
    next(new AppError('Invalid authentication token', 401, 'INVALID_TOKEN'));
  }
};
