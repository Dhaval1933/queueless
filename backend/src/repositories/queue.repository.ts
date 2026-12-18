import type { ClientSession, FilterQuery } from 'mongoose';
import type { QueueStatus } from '../constants/enums';
import { Queue, type QueueDocument } from '../models';
import { BaseRepository } from './base.repository';

export class QueueRepository extends BaseRepository<QueueDocument> {
  constructor() {
    super(Queue);
  }

  async findByBusinessId(
    businessId: string,
    status?: QueueStatus,
    session?: ClientSession
  ): Promise<QueueDocument[]> {
    const filter: FilterQuery<QueueDocument> = { businessId };
    if (status) {
      filter.status = status;
    }
    return this.findMany(filter, { sort: { createdAt: 1 } }, session);
  }

  async findActiveQueues(businessId?: string): Promise<QueueDocument[]> {
    const filter: FilterQuery<QueueDocument> = { status: 'OPEN' };
    if (businessId) {
      filter.businessId = businessId;
    }
    return this.model
      .find(filter)
      .populate('businessId', 'name address')
      .sort({ createdAt: -1 })
      .exec();
  }

  async findByIds(ids: string[]): Promise<QueueDocument[]> {
    if (ids.length === 0) return [];
    return this.model
      .find({ _id: { $in: ids } })
      .populate('businessId', 'name address')
      .sort({ createdAt: 1 })
      .exec();
  }

  async findByPublicCode(publicCode: string): Promise<QueueDocument | null> {
    return this.model
      .findOne({ publicCode })
      .populate('businessId', 'name description address operatingHours')
      .exec();
  }

  async rotatePublicCode(queueId: string, nextCode: string): Promise<QueueDocument | null> {
    return this.model
      .findByIdAndUpdate(
        queueId,
        { $set: { publicCode: nextCode } },
        { new: true, runValidators: true }
      )
      .exec();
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

  /**
   * Conditionally & atomically allocates the next sequential ticket number ONLY
   * when the queue status is OPEN. Prevents race conditions with pause/close.
   */
  async incrementTicketCounterIfOpenAtomic(
    queueId: string,
    session?: ClientSession
  ): Promise<QueueDocument | null> {
    return this.model
      .findOneAndUpdate(
        { _id: queueId, status: 'OPEN' },
        { $inc: { currentTicketCounter: 1 } },
        { new: true, session }
      )
      .exec();
  }
}
