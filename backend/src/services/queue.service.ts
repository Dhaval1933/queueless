import mongoose, { type Types } from 'mongoose';
import type { QueueEventType, QueueStatus } from '../constants/enums';
import { AppError } from '../middleware/errorHandler';
import { Queue, type QueueDocument } from '../models';
import {
  businessRepository,
  businessStaffRepository,
  queueEventRepository,
  queueRepository,
} from '../repositories';
import type { CreateQueueInput, UpdateQueueInput } from '../validations/queue.validation';
import { BaseService } from './base.service';

export class QueueService extends BaseService {
  async listActiveQueues(businessId?: string): Promise<QueueDocument[]> {
    return queueRepository.findActiveQueues(businessId);
  }

  async listBusinessQueues(businessId: string, status?: QueueStatus): Promise<QueueDocument[]> {
    this.assertFound(await businessRepository.findById(businessId), 'Business');
    return queueRepository.findByBusinessId(businessId, status);
  }

  async listAssignedQueuesForStaff(userId: string): Promise<QueueDocument[]> {
    const memberships = await businessStaffRepository.findByUserId(userId);
    const queueIds = Array.from(
      new Set(memberships.flatMap((m) => m.assignedQueues.map((id) => String(id))))
    );
    return queueRepository.findByIds(queueIds);
  }

  async getQueueById(queueId: string): Promise<QueueDocument> {
    const queue = await Queue.findById(queueId)
      .populate('businessId', 'name address operatingHours')
      .exec();
    return this.assertFound(queue, 'Queue');
  }

  async createQueue(
    businessId: string,
    actorId: string,
    input: CreateQueueInput
  ): Promise<QueueDocument> {
    this.assertFound(await businessRepository.findById(businessId), 'Business');

    const created = await queueRepository.create({
      businessId: new mongoose.Types.ObjectId(businessId),
      name: input.name,
      description: input.description ?? '',
      averageServiceTime: input.averageServiceTime,
      status: input.status,
      currentTicketCounter: 0,
    });

    await queueEventRepository.recordEvent({
      queueId: created._id as Types.ObjectId,
      eventType: 'QUEUE_CREATED',
      performedBy: actorId,
      metadata: {
        status: created.status,
        averageServiceTime: created.averageServiceTime,
      },
    });

    return created;
  }

  async updateQueue(queueId: string, input: UpdateQueueInput): Promise<QueueDocument> {
    const updated = await queueRepository.updateById(queueId, { $set: input });
    return this.assertFound(updated, 'Queue');
  }

  private async transitionStatus(
    queueId: string,
    actorId: string,
    allowedFromStatuses: readonly QueueStatus[],
    targetStatus: QueueStatus,
    eventType: QueueEventType,
    invalidMessage: string
  ): Promise<QueueDocument> {
    const existing = this.assertFound(await queueRepository.findById(queueId), 'Queue');
    if (!allowedFromStatuses.includes(existing.status)) {
      throw new AppError(
        `${invalidMessage} (current status: ${existing.status})`,
        409,
        'INVALID_QUEUE_TRANSITION'
      );
    }

    const updated = await Queue.findOneAndUpdate(
      { _id: queueId, status: { $in: [...allowedFromStatuses] } },
      { $set: { status: targetStatus } },
      { new: true, runValidators: true }
    ).exec();

    if (!updated) {
      throw new AppError(invalidMessage, 409, 'INVALID_QUEUE_TRANSITION');
    }

    await queueEventRepository.recordEvent({
      queueId: updated._id as Types.ObjectId,
      eventType,
      performedBy: actorId,
      metadata: {
        fromStatus: existing.status,
        toStatus: targetStatus,
      },
    });

    return updated;
  }

  async activateQueue(queueId: string, actorId: string): Promise<QueueDocument> {
    return this.transitionStatus(
      queueId,
      actorId,
      ['CLOSED', 'PAUSED'],
      'OPEN',
      'QUEUE_OPENED',
      'Only paused or closed queues can be activated'
    );
  }

  async pauseQueue(queueId: string, actorId: string): Promise<QueueDocument> {
    return this.transitionStatus(
      queueId,
      actorId,
      ['OPEN'],
      'PAUSED',
      'QUEUE_PAUSED',
      'Only open queues can be paused'
    );
  }

  async resumeQueue(queueId: string, actorId: string): Promise<QueueDocument> {
    return this.transitionStatus(
      queueId,
      actorId,
      ['PAUSED'],
      'OPEN',
      'QUEUE_OPENED',
      'Only paused queues can be resumed'
    );
  }

  async closeQueue(queueId: string, actorId: string): Promise<QueueDocument> {
    return this.transitionStatus(
      queueId,
      actorId,
      ['OPEN', 'PAUSED'],
      'CLOSED',
      'QUEUE_CLOSED',
      'Queue is already closed'
    );
  }
}

export const queueService = new QueueService();
