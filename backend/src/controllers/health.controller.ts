import { NextFunction, Request, Response } from 'express';
import { getHealthStatus } from '../services/health.service';

export const getHealth = async (
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const health = await getHealthStatus();
    const httpStatus = health.database.connected ? 200 : 503;
    res.status(httpStatus).json(health);
  } catch (err) {
    next(err);
  }
};
