import { Response } from 'express';

export interface SuccessEnvelope<T> {
  success: true;
  data: T;
  meta?: Record<string, unknown>;
}

export const sendSuccess = <T>(
  res: Response,
  data: T,
  statusCode = 200,
  meta?: Record<string, unknown>
): void => {
  const body: SuccessEnvelope<T> = {
    success: true,
    data,
    ...(meta ? { meta } : {}),
  };
  res.status(statusCode).json(body);
};

export const sendCreated = <T>(
  res: Response,
  data: T,
  meta?: Record<string, unknown>
): void => {
  sendSuccess(res, data, 201, meta);
};
