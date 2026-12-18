import type { ClientSession, Types } from 'mongoose';
import type { QueueEventType } from '../constants/enums';
import { QueueEvent, type QueueEventDocument } from '../models';
import { BaseRepository } from './base.repository';

export interface RecordQueueEventInput {
  queueId: string | Types.ObjectId;
  ticketId?: string | Types.ObjectId | null;
  eventType: QueueEventType;
  performedBy: string | Types.ObjectId;
  metadata?: Record<string, unknown>;
}

export class QueueEventRepository extends BaseRepository<QueueEventDocument> {
  constructor() {
    super(QueueEvent);
  }

  async recordEvent(
    input: RecordQueueEventInput,
    session?: ClientSession
  ): Promise<QueueEventDocument> {
    return this.create(
      {
        queueId: input.queueId as Types.ObjectId,
        ticketId: (input.ticketId ?? null) as Types.ObjectId | null,
        eventType: input.eventType,
        performedBy: input.performedBy as Types.ObjectId,
        metadata: input.metadata ?? {},
      },
      session
    );
  }

  async findByQueue(
    queueId: string,
    limit = 50,
    session?: ClientSession
  ): Promise<QueueEventDocument[]> {
    return this.findMany({ queueId }, { sort: { createdAt: -1 }, limit }, session);
  }
}
