import type { ClientSession } from 'mongoose';
import { Queue, type QueueDocument } from '../models';
import { BaseRepository } from './base.repository';

export class QueueRepository extends BaseRepository<QueueDocument> {
  constructor() {
    super(Queue);
  }

  async findByBusinessId(businessId: string, session?: ClientSession): Promise<QueueDocument[]> {
    return this.findMany({ businessId }, { sort: { createdAt: 1 } }, session);
  }

  /**
   * Atomically increments `currentTicketCounter` using MongoDB's single-document
   * write lock (`findOneAndUpdate` + `$inc`). Never uses countDocuments() + 1.
   */
  async incrementTicketCounterAtomic(
    queueId: string,
    session?: ClientSession
  ): Promise<QueueDocument | null> {
    return this.model
      .findOneAndUpdate(
        { _id: queueId },
        { $inc: { currentTicketCounter: 1 } },
        { new: true, session }
      )
      .exec();
  }
}
