import { NextFunction, Request, Response } from 'express';
import { AppError } from './errorHandler';

const FORBIDDEN_PROTOTYPE_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function findUnsafeKey(value: unknown, depth = 0): string | null {
  if (depth > 16 || value === null || typeof value !== 'object') {
    return null;
  }

  if (Array.isArray(value)) {
    for (const item of value) {
      const hit = findUnsafeKey(item, depth + 1);
      if (hit) return hit;
    }
    return null;
  }

  for (const key of Object.keys(value as Record<string, unknown>)) {
    if (key.startsWith('$') || key.includes('.') || FORBIDDEN_PROTOTYPE_KEYS.has(key)) {
      return key;
    }
    const nested = findUnsafeKey((value as Record<string, unknown>)[key], depth + 1);
    if (nested) return nested;
  }

  return null;
}

/**
 * Rejects MongoDB operator injection keys (`$...`, dotted paths) and prototype
 * pollution keys at the HTTP boundary without disabling internal `$in` queries.
 */
export const sanitizeInput = (req: Request, _res: Response, next: NextFunction): void => {
  const unsafeBodyKey = findUnsafeKey(req.body);
  if (unsafeBodyKey) {
    next(
      new AppError(
        `Rejected unsafe key "${unsafeBodyKey}" in request body`,
        400,
        'UNSAFE_INPUT'
      )
    );
    return;
  }

  const unsafeQueryKey = findUnsafeKey(req.query);
  if (unsafeQueryKey) {
    next(
      new AppError(
        `Rejected unsafe key "${unsafeQueryKey}" in query parameters`,
        400,
        'UNSAFE_INPUT'
      )
    );
    return;
  }

  const unsafeParamKey = findUnsafeKey(req.params);
  if (unsafeParamKey) {
    next(
      new AppError(
        `Rejected unsafe key "${unsafeParamKey}" in route parameters`,
        400,
        'UNSAFE_INPUT'
      )
    );
    return;
  }

  next();
};
