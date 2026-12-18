import mongoose, { type ClientSession } from 'mongoose';
import { AppError } from '../middleware/errorHandler';
import { checkReplicaSetSupport } from './database';

interface MongoTransientError {
  code?: number;
  errorLabels?: string[];
  hasErrorLabel?: (label: string) => boolean;
}

const isTransientTransactionError = (err: unknown): boolean => {
  if (typeof err !== 'object' || err === null) return false;
  const mongoErr = err as MongoTransientError;
  if (mongoErr.code === 112) return true;
  if (typeof mongoErr.hasErrorLabel === 'function') {
    return (
      mongoErr.hasErrorLabel('TransientTransactionError') ||
      mongoErr.hasErrorLabel('UnknownTransactionCommitResult')
    );
  }
  if (Array.isArray(mongoErr.errorLabels)) {
    return (
      mongoErr.errorLabels.includes('TransientTransactionError') ||
      mongoErr.errorLabels.includes('UnknownTransactionCommitResult')
    );
  }
  return false;
};

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Executes a multi-document MongoDB ACID transaction with jittered retry
 * on transient write conflicts. Requires a MongoDB Replica Set.
 */
export const runInTransaction = async <T>(
  operation: (session: ClientSession) => Promise<T>,
  maxRetries = 10
): Promise<T> => {
  const hasReplicaSet = await checkReplicaSetSupport();
  if (!hasReplicaSet) {
    throw new AppError(
      'MongoDB transactions require a Replica Set deployment.',
      500,
      'REPLICA_SET_REQUIRED'
    );
  }

  let attempt = 0;
  let lastError: unknown;

  while (attempt < maxRetries) {
    attempt += 1;
    const session = await mongoose.startSession();
    try {
      let result!: T;
      await session.withTransaction(async () => {
        result = await operation(session);
      });
      return result;
    } catch (err) {
      lastError = err;
      if (isTransientTransactionError(err) && attempt < maxRetries) {
        const backoffMs = Math.min(250, 25 * attempt) + Math.floor(Math.random() * 40);
        await sleep(backoffMs);
        continue;
      }
      throw err;
    } finally {
      await session.endSession();
    }
  }

  throw lastError;
};
