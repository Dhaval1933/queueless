import type { ClientSession } from 'mongoose';
import { ServiceHistory, type ServiceHistoryDocument } from '../models';
import { BaseRepository } from './base.repository';

export class ServiceHistoryRepository extends BaseRepository<ServiceHistoryDocument> {
  constructor() {
    super(ServiceHistory);
  }

  async findRecentByQueue(
    queueId: string,
    limit = 50,
    session?: ClientSession
  ): Promise<ServiceHistoryDocument[]> {
    return this.findMany({ queueId }, { sort: { createdAt: -1 }, limit }, session);
  }
}
