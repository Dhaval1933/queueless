import { NextFunction, Request, Response } from 'express';
import { ZodError, type ZodTypeAny } from 'zod';
import { AppError } from './errorHandler';

export interface RequestValidationSchemas {
  body?: ZodTypeAny;
  params?: ZodTypeAny;
  query?: ZodTypeAny;
}

const parseSection = <T>(
  schema: ZodTypeAny,
  value: unknown,
  location: 'body' | 'params' | 'query'
): T => {
  try {
    return schema.parse(value) as T;
  } catch (err) {
    if (err instanceof ZodError) {
      const details = err.issues.map((issue) => ({
        location,
        path: issue.path.join('.'),
        message: issue.message,
      }));
      throw new AppError('Request validation failed', 400, 'VALIDATION_ERROR', details);
    }
    throw err;
  }
};

export const validateRequest = (schemas: RequestValidationSchemas) => {
  return (req: Request, _res: Response, next: NextFunction): void => {
    try {
      if (schemas.params) {
        req.params = parseSection<Request['params']>(schemas.params, req.params, 'params');
      }
      if (schemas.query) {
        req.query = parseSection<Request['query']>(schemas.query, req.query, 'query');
      }
      if (schemas.body) {
        req.body = parseSection<Request['body']>(schemas.body, req.body, 'body');
      }
      next();
    } catch (err) {
      next(err);
    }
  };
};
