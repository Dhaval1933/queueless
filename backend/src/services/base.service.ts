import type { ClientSession } from 'mongoose';
import { runInTransaction } from '../config/transaction';
import { AppError } from '../middleware/errorHandler';

export abstract class BaseService {
  protected assertFound<T>(entity: T | null | undefined, label: string): T {
    if (!entity) {
      throw new AppError(`${label} not found`, 404, 'NOT_FOUND');
    }
    return entity;
  }

  protected async withTransaction<T>(
    operation: (session: ClientSession) => Promise<T>
  ): Promise<T> {
    return runInTransaction(operation);
  }
}
