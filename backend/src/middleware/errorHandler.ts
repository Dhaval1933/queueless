import { NextFunction, Request, Response } from 'express';
import mongoose from 'mongoose';
import { ZodError } from 'zod';
import { env } from '../config/env';

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly isOperational: boolean;
  public readonly details?: unknown;

  constructor(
    message: string,
    statusCode = 500,
    code = 'INTERNAL_ERROR',
    details?: unknown,
    isOperational = true
  ) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    this.isOperational = isOperational;
    Error.captureStackTrace(this, this.constructor);
  }
}

interface MongoDuplicateError extends Error {
  code: number;
  keyValue?: Record<string, unknown>;
}

const isMongoDuplicateError = (err: unknown): err is MongoDuplicateError => {
  return (
    typeof err === 'object' &&
    err !== null &&
    'code' in err &&
    (err as { code: unknown }).code === 11000
  );
};

interface JsonSyntaxError extends SyntaxError {
  status?: number;
  body?: unknown;
}

const isJsonSyntaxError = (err: unknown): err is JsonSyntaxError => {
  return err instanceof SyntaxError && 'body' in err;
};

export const errorHandler = (
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): void => {
  let statusCode = 500;
  let code = 'INTERNAL_ERROR';
  let message = 'Internal server error';
  let details: unknown;

  if (err instanceof AppError) {
    statusCode = err.statusCode;
    code = err.code;
    message = err.message;
    details = err.details;
  } else if (err instanceof ZodError) {
    statusCode = 400;
    code = 'VALIDATION_ERROR';
    message = 'Request validation failed';
    details = err.issues.map((issue) => ({
      path: issue.path.join('.'),
      message: issue.message,
    }));
  } else if (err instanceof mongoose.Error.ValidationError) {
    statusCode = 400;
    code = 'VALIDATION_ERROR';
    message = 'Database validation failed';
    details = Object.values(err.errors).map((e) => ({
      field: e.path,
      message: e.message,
    }));
  } else if (err instanceof mongoose.Error.CastError) {
    statusCode = 400;
    code = 'INVALID_IDENTIFIER';
    message = `Invalid value for field "${err.path}"`;
  } else if (isMongoDuplicateError(err)) {
    statusCode = 409;
    const isActiveTicketDup = err.message.includes('uniq_active_customer_ticket_per_queue');
    const isServingDup = err.message.includes('uniq_single_serving_ticket_per_queue');
    if (isActiveTicketDup) {
      code = 'DUPLICATE_ACTIVE_TICKET';
      message = 'Customer already has an active ticket in this queue';
    } else if (isServingDup) {
      code = 'QUEUE_ALREADY_SERVING';
      message = 'Another ticket is currently being served in this queue';
    } else {
      code = 'DUPLICATE_KEY';
      message = 'A record with the same unique value already exists';
    }
    details =
      env.nodeEnv === 'production'
        ? { fields: Object.keys(err.keyValue ?? {}) }
        : err.keyValue;
  } else if (isJsonSyntaxError(err)) {
    statusCode = 400;
    code = 'INVALID_JSON';
    message = 'Malformed JSON request payload';
  } else if (err instanceof Error) {
    message = env.nodeEnv === 'production' ? 'Internal server error' : err.message;
  }

  if (statusCode >= 500) {
    console.error('[error]', err);
  }

  res.status(statusCode).json({
    success: false,
    error: {
      code,
      message,
      ...(details !== undefined ? { details } : {}),
      ...(env.nodeEnv !== 'production' && err instanceof Error ? { stack: err.stack } : {}),
    },
  });
};
