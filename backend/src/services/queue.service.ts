import mongoose, { type Types } from 'mongoose';
import QRCode from 'qrcode';
import { env } from '../config/env';
import type { QueueEventType, QueueStatus } from '../constants/enums';
import { AppError } from '../middleware/errorHandler';
import {
  Queue,
  generateQueuePublicCode,
  type OperatingHour,
  type QueueDocument,
} from '../models';
import {
  businessRepository,
  businessStaffRepository,
  queueEventRepository,
  queueRepository,
  ticketRepository,
} from '../repositories';
import { emitQueueUpdated } from '../realtime/emitter';
import { Ticket } from '../models';
import { mlClientService } from './mlClient.service';
import type { CreateQueueInput, UpdateQueueInput } from '../validations/queue.validation';
import { BaseService } from './base.service';
import { waitTimeService, type EstimationSource } from './waitTime.service';

export interface PublicQueueInfoDto {
  publicCode: string;
  name: string;
  description: string;
  status: QueueStatus;
  isJoinable: boolean;
  averageServiceTime: number;
  waitingCount: number;
  peopleAheadForNewJoin: number;
  estimatedWaitSeconds: number;
  estimationSource: EstimationSource;
  nowServingTicketNumber: number | null;
  business: {
    name: string;
    description: string;
    address: string;
    operatingHours: OperatingHour[];
  };
}

export interface QueueQrDto {
  publicCode: string;
  queueName: string;
  businessName: string;
  status: QueueStatus;
  joinUrl: string;
  qrSvg: string;
  qrPngDataUrl: string;
}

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

  async getPublicQueueByCode(publicCode: string): Promise<PublicQueueInfoDto> {
    const queue = this.assertFound(await queueRepository.findByPublicCode(publicCode), 'Queue');
    const queueId = String(queue._id);
    const biz = queue.businessId as unknown as {
      name: string;
      description: string;
      address: string;
      operatingHours: OperatingHour[];
    };

    const [waitingCount, inProgressCount, nowServing, duration] = await Promise.all([
      Ticket.countDocuments({ queueId, status: 'WAITING' }).exec(),
      ticketRepository.countActiveInProgress(queueId),
      ticketRepository.findCurrentlyServing(queueId),
      waitTimeService.getEffectiveServiceDuration(queueId, queue.averageServiceTime),
    ]);

    const peopleAheadForNewJoin = waitingCount + inProgressCount;

    // Deliberately omit internal MongoDB _id / ownerId from public QR responses.
    return {
      publicCode: queue.publicCode,
      name: queue.name,
      description: queue.description,
      status: queue.status,
      isJoinable: queue.status === 'OPEN',
      averageServiceTime: queue.averageServiceTime,
      waitingCount,
      peopleAheadForNewJoin,
      estimatedWaitSeconds: peopleAheadForNewJoin * duration.serviceTimeSec,
      estimationSource: duration.source,
      nowServingTicketNumber: nowServing ? nowServing.ticketNumber : null,
      business: {
        name: biz.name,
        description: biz.description,
        address: biz.address,
        operatingHours: biz.operatingHours ?? [],
      },
    };
  }

  async generateQueueQr(queueId: string, originOverride?: string): Promise<QueueQrDto> {
    let queueDoc = this.assertFound(
      await Queue.findById(queueId).populate('businessId', 'name').exec(),
      'Queue'
    );

    if (!queueDoc.publicCode) {
      await queueRepository.rotatePublicCode(queueId, generateQueuePublicCode());
      queueDoc = this.assertFound(
        await Queue.findById(queueId).populate('businessId', 'name').exec(),
        'Queue'
      );
    }

    const biz = queueDoc.businessId as unknown as { name: string };
    const baseUrl = (originOverride || env.publicAppUrl).replace(/\/+$/, '');
    const joinUrl = `${baseUrl}/q/${queueDoc.publicCode}`;

    const [qrSvg, qrPngDataUrl] = await Promise.all([
      QRCode.toString(joinUrl, {
        type: 'svg',
        margin: 2,
        width: 512,
        errorCorrectionLevel: 'M',
        color: { dark: '#0B162C', light: '#FFFFFF' },
      }),
      QRCode.toDataURL(joinUrl, {
        margin: 2,
        width: 1024,
        errorCorrectionLevel: 'M',
        color: { dark: '#0B162C', light: '#FFFFFF' },
      }),
    ]);

    return {
      publicCode: queueDoc.publicCode,
      queueName: queueDoc.name,
      businessName: biz.name,
      status: queueDoc.status,
      joinUrl,
      qrSvg,
      qrPngDataUrl,
    };
  }

  async rotateQueueQr(
    queueId: string,
    actorId: string,
    originOverride?: string
  ): Promise<QueueQrDto> {
    this.assertFound(await queueRepository.findById(queueId), 'Queue');
    const nextCode = generateQueuePublicCode();
    await queueRepository.rotatePublicCode(queueId, nextCode);

    await queueEventRepository.recordEvent({
      queueId,
      eventType: 'QUEUE_OPENED',
      performedBy: actorId,
      metadata: { action: 'QR_ROTATED', publicCode: nextCode },
    });

    await emitQueueUpdated(queueId);

    return this.generateQueueQr(queueId, originOverride);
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
    const updated = this.assertFound(
      await queueRepository.updateById(queueId, { $set: input }),
      'Queue'
    );
    mlClientService.invalidateQueuePredictionCache(queueId);
    await emitQueueUpdated(String(updated._id));
    return updated;
  }

  async getQueueWaitEstimate(queueId: string) {
    const estimate = await waitTimeService.computeQueueWaitEstimate(queueId);
    return this.assertFound(estimate, 'Queue');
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

    mlClientService.invalidateQueuePredictionCache(String(updated._id));
    await emitQueueUpdated(String(updated._id));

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
