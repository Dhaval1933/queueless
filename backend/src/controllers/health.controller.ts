import { Request, Response } from 'express';
import { getHealthStatus } from '../services/health.service';
import { asyncHandler } from '../utils/asyncHandler';

export const getHealth = asyncHandler(async (_req: Request, res: Response): Promise<void> => {
  const health = await getHealthStatus();
  const httpStatus = health.database.connected ? 200 : 503;
  res.status(httpStatus).json(health);
});
