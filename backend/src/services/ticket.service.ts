import mongoose, { type Types } from 'mongoose';
import type { QueueEventType, TicketStatus } from '../constants/enums';
import { AppError } from '../middleware/errorHandler';
import { Queue, Ticket, type TicketDocument } from '../models';
import {
  queueEventRepository,
  queueRepository,
  serviceHistoryRepository,
  ticketRepository,
} from '../repositories';
import { emitQueueUpdated, emitTicketEvent } from '../realtime/emitter';
import { BaseService } from './base.service';
import { mlClientService } from './mlClient.service';
import { assertValidTicketTransition } from './ticketStateMachine';
import { waitTimeService, type EstimationSource } from './waitTime.service';

export interface TicketDetailDto {
  id: string;
  queueId: string;
  queuePublicCode: string;
  queueName: string;
  queueStatus: string;
  businessId: string;
  businessName: string;
  businessAddress: string;
  customerId: string;
  customerName?: string;
  customerEmail?: string;
  ticketNumber: number;
  status: TicketStatus;
  joinedAt: Date;
  calledAt: Date | null;
  servingStartedAt: Date | null;
  servedAt: Date | null;
  queuePosition: number | null;
  peopleAhead: number | null;
  estimatedWaitSeconds: number;
  predictedWaitMinutes: number;
  baselineEstimatedWaitSeconds: number;
  estimationSource: EstimationSource;
  effectiveServiceTimeSec: number;
  predictionModelVersion: string | null;
  predictionFallbackReason: string | null;
  isEstimate: boolean;
  predictionDisclaimer: string;
  nowServingTicketNumber: number | null;
}

export class TicketService extends BaseService {
  private assembleTicketDto(params: {
    ticket: TicketDocument;
    queueId: string;
    queuePublicCode: string;
    queueName: string;
    queueStatus: string;
    businessId: string;
    businessName: string;
    businessAddress: string;
    nowServingTicketNumber: number | null;
    queuePosition: number | null;
    peopleAhead: number | null;
    estimatedWaitSeconds: number;
    predictedWaitMinutes: number;
    baselineEstimatedWaitSeconds: number;
    estimationSource: EstimationSource;
    effectiveServiceTimeSec: number;
    predictionModelVersion: string | null;
    predictionFallbackReason: string | null;
    predictionDisclaimer: string;
  }): TicketDetailDto {
    const { ticket } = params;
    const customerPopulated =
      typeof ticket.customerId === 'object' && 'name' in ticket.customerId
        ? (ticket.customerId as unknown as { _id: Types.ObjectId; name: string; email: string })
        : null;

    return {
      id: String(ticket._id),
      queueId: params.queueId,
      queuePublicCode: params.queuePublicCode,
      queueName: params.queueName,
      queueStatus: params.queueStatus,
      businessId: params.businessId,
      businessName: params.businessName,
      businessAddress: params.businessAddress,
      customerId: customerPopulated ? String(customerPopulated._id) : String(ticket.customerId),
      ...(customerPopulated
        ? { customerName: customerPopulated.name, customerEmail: customerPopulated.email }
        : {}),
      ticketNumber: ticket.ticketNumber,
      status: ticket.status,
      joinedAt: ticket.joinedAt,
      calledAt: ticket.calledAt,
      servingStartedAt: ticket.servingStartedAt,
      servedAt: ticket.servedAt,
      queuePosition: params.queuePosition,
      peopleAhead: params.peopleAhead,
      estimatedWaitSeconds: params.estimatedWaitSeconds,
      predictedWaitMinutes: params.predictedWaitMinutes,
      baselineEstimatedWaitSeconds: params.baselineEstimatedWaitSeconds,
      estimationSource: params.estimationSource,
      effectiveServiceTimeSec: params.effectiveServiceTimeSec,
      predictionModelVersion: params.predictionModelVersion,
      predictionFallbackReason: params.predictionFallbackReason,
      isEstimate: true,
      predictionDisclaimer: params.predictionDisclaimer,
      nowServingTicketNumber: params.nowServingTicketNumber,
    };
  }

  private async hydrateTicket(ticket: TicketDocument): Promise<TicketDetailDto> {
    const rawQueueId =
      typeof ticket.queueId === 'object' && '_id' in ticket.queueId
        ? String((ticket.queueId as { _id: Types.ObjectId })._id)
        : String(ticket.queueId);

    const queue = this.assertFound(
      await Queue.findById(rawQueueId).populate('businessId', 'name address').exec(),
      'Queue'
    );
    const bizObj = queue.businessId as unknown as {
      _id: Types.ObjectId;
      name: string;
      address: string;
    };

    const [estimate, nowServing] = await Promise.all([
      waitTimeService.computeTicketEstimateWithMl(
        {
          queueId: rawQueueId,
          ticketNumber: ticket.ticketNumber,
          status: ticket.status,
        },
        {
          name: queue.name,
          description: queue.description,
          averageServiceTime: queue.averageServiceTime,
          businessName: bizObj.name,
        }
      ),
      ticketRepository.findCurrentlyServing(rawQueueId),
    ]);

    return this.assembleTicketDto({
      ticket,
      queueId: rawQueueId,
      queuePublicCode: queue.publicCode,
      queueName: queue.name,
      queueStatus: queue.status,
      businessId: String(bizObj._id),
      businessName: bizObj.name,
      businessAddress: bizObj.address,
      nowServingTicketNumber: nowServing ? nowServing.ticketNumber : null,
      queuePosition: estimate.queuePosition,
      peopleAhead: estimate.peopleAhead,
      estimatedWaitSeconds: estimate.estimatedWaitSeconds,
      predictedWaitMinutes: estimate.predictedWaitMinutes,
      baselineEstimatedWaitSeconds: estimate.baselineWaitSeconds,
      estimationSource: estimate.estimationSource,
      effectiveServiceTimeSec: estimate.effectiveServiceTimeSec,
      predictionModelVersion: estimate.predictionModelVersion,
      predictionFallbackReason: estimate.predictionFallbackReason,
      predictionDisclaimer: estimate.predictionDisclaimer,
    });
  }

  async joinQueue(queueId: string, customerId: string): Promise<TicketDetailDto> {
    const createdTicket = await this.withTransaction(async (session) => {
      // Conditionally & atomically allocate next sequential number ONLY if queue is OPEN.
      const updatedQueue = await queueRepository.incrementTicketCounterIfOpenAtomic(
        queueId,
        session
      );

      if (!updatedQueue) {
        const existingQueue = await queueRepository.findById(queueId, session);
        if (!existingQueue) {
          throw new AppError('Queue not found', 404, 'NOT_FOUND');
        }
        throw new AppError(
          `Queue is currently ${existingQueue.status} and not accepting new tickets`,
          409,
          'QUEUE_NOT_OPEN'
        );
      }

      const now = new Date();
      const [ticket] = await Ticket.create(
        [
          {
            queueId: new mongoose.Types.ObjectId(queueId),
            customerId: new mongoose.Types.ObjectId(customerId),
            ticketNumber: updatedQueue.currentTicketCounter,
            status: 'WAITING',
            joinedAt: now,
          },
        ],
        { session }
      );

      await queueEventRepository.recordEvent(
        {
          queueId,
          ticketId: ticket._id as Types.ObjectId,
          eventType: 'TICKET_JOINED',
          performedBy: customerId,
          metadata: { ticketNumber: ticket.ticketNumber },
        },
        session
      );

      return ticket;
    });

    mlClientService.invalidateQueuePredictionCache(queueId);
    const detail = await this.getTicketDetails(String(createdTicket._id));

    // Persist initial forecast snapshot asynchronously without ever failing ticket creation
    try {
      await Ticket.updateOne(
        { _id: createdTicket._id },
        {
          $set: {
            predictedWaitSeconds: detail.estimatedWaitSeconds,
            predictionSource: detail.estimationSource,
            predictionModelVersion: detail.predictionModelVersion,
          },
        }
      ).exec();
    } catch (err) {
      console.warn('[ticket] Failed to store initial predictedWaitSeconds:', err);
    }

    await emitTicketEvent('ticket_created', detail);
    return detail;
  }

  async joinQueueByPublicCode(publicCode: string, customerId: string): Promise<TicketDetailDto> {
    const queue = this.assertFound(await queueRepository.findByPublicCode(publicCode), 'Queue');
    if (queue.status !== 'OPEN') {
      throw new AppError(
        `Queue is currently ${queue.status} and not accepting new tickets`,
        409,
        'QUEUE_NOT_OPEN'
      );
    }
    return this.joinQueue(String(queue._id), customerId);
  }

  async getTicketDetails(ticketId: string): Promise<TicketDetailDto> {
    const ticket = this.assertFound(
      await Ticket.findById(ticketId).populate('customerId', 'name email').exec(),
      'Ticket'
    );
    return this.hydrateTicket(ticket);
  }

  async getCustomerTickets(customerId: string): Promise<{
    activeTickets: TicketDetailDto[];
    historyTickets: TicketDetailDto[];
  }> {
    const tickets = await ticketRepository.findByCustomerId(customerId);
    const activeSet = new Set<TicketStatus>(['WAITING', 'CALLED', 'SERVING']);

    const activeDocs = tickets.filter((t) => activeSet.has(t.status));
    const historyDocs = tickets.filter((t) => !activeSet.has(t.status));

    // Only hydrate active tickets with live positions & ML wait times;
    // terminal history tickets assemble directly from populated docs (zero N+1 queries).
    const activeTickets = await Promise.all(activeDocs.map((t) => this.hydrateTicket(t)));
    const historyTickets = historyDocs.map((ticket) => {
      const qObj = ticket.queueId as unknown as {
        _id?: Types.ObjectId;
        name?: string;
        publicCode?: string;
        status?: string;
        averageServiceTime?: number;
        businessId?: { _id?: Types.ObjectId; name?: string; address?: string };
      };
      const predSec = ticket.predictedWaitSeconds ?? 0;
      return this.assembleTicketDto({
        ticket,
        queueId: qObj?._id ? String(qObj._id) : String(ticket.queueId),
        queuePublicCode: qObj?.publicCode ?? '',
        queueName: qObj?.name ?? 'Queue',
        queueStatus: qObj?.status ?? 'OPEN',
        businessId: qObj?.businessId?._id ? String(qObj.businessId._id) : '',
        businessName: qObj?.businessId?.name ?? 'Business',
        businessAddress: qObj?.businessId?.address ?? '',
        nowServingTicketNumber: null,
        queuePosition: null,
        peopleAhead: null,
        estimatedWaitSeconds: predSec,
        predictedWaitMinutes: Number((predSec / 60).toFixed(2)),
        baselineEstimatedWaitSeconds: predSec,
        estimationSource: ticket.predictionSource ?? 'FALLBACK_DEFAULT',
        effectiveServiceTimeSec: qObj?.averageServiceTime ?? 300,
        predictionModelVersion: ticket.predictionModelVersion ?? null,
        predictionFallbackReason: null,
        predictionDisclaimer:
          'Historical forecast snapshot stored when joining queue — estimate only.',
      });
    });

    return {
      activeTickets,
      historyTickets,
    };
  }

  async listQueueTickets(queueId: string, status?: TicketStatus) {
    const queue = this.assertFound(
      await Queue.findById(queueId).populate('businessId', 'name address').exec(),
      'Queue'
    );
    const bizObj = queue.businessId as unknown as {
      _id: Types.ObjectId;
      name: string;
      address: string;
    };

    const [tickets, nowServing, inProgressCount, duration, queueWaitEstimate] = await Promise.all([
      ticketRepository.findQueueTickets(queueId, status),
      ticketRepository.findCurrentlyServing(queueId),
      ticketRepository.countActiveInProgress(queueId),
      waitTimeService.getEffectiveServiceDuration(queueId, queue.averageServiceTime),
      waitTimeService.computeQueueWaitEstimate(queueId),
    ]);

    const nowServingTicketNumber = nowServing ? nowServing.ticketNumber : null;
    const effectiveServiceSec = duration.serviceTimeSec;
    const defaultDisclaimer =
      'Estimate only — predicted waiting times are statistical forecasts and may vary based on live service complexity.';

    // Compute queue positions & baseline wait estimates in a single O(N) pass (eliminates N+1 DB loops)
    let waitingSeen = 0;
    const hydratedTickets = tickets.map((ticket) => {
      let queuePosition: number | null = null;
      let peopleAhead: number | null = null;
      let estimatedWaitSeconds = 0;

      if (ticket.status === 'CALLED' || ticket.status === 'SERVING') {
        queuePosition = 0;
        peopleAhead = 0;
      } else if (ticket.status === 'WAITING') {
        peopleAhead = waitingSeen + inProgressCount;
        queuePosition = peopleAhead + 1;
        estimatedWaitSeconds = peopleAhead * effectiveServiceSec;
        waitingSeen += 1;
      }

      return this.assembleTicketDto({
        ticket,
        queueId,
        queuePublicCode: queue.publicCode,
        queueName: queue.name,
        queueStatus: queue.status,
        businessId: String(bizObj._id),
        businessName: bizObj.name,
        businessAddress: bizObj.address,
        nowServingTicketNumber,
        queuePosition,
        peopleAhead,
        estimatedWaitSeconds,
        predictedWaitMinutes: Number((estimatedWaitSeconds / 60).toFixed(2)),
        baselineEstimatedWaitSeconds: estimatedWaitSeconds,
        estimationSource: duration.source,
        effectiveServiceTimeSec: effectiveServiceSec,
        predictionModelVersion: null,
        predictionFallbackReason: null,
        predictionDisclaimer: defaultDisclaimer,
      });
    });

    const nowServingDto = nowServing
      ? this.assembleTicketDto({
          ticket: nowServing,
          queueId,
          queuePublicCode: queue.publicCode,
          queueName: queue.name,
          queueStatus: queue.status,
          businessId: String(bizObj._id),
          businessName: bizObj.name,
          businessAddress: bizObj.address,
          nowServingTicketNumber,
          queuePosition: 0,
          peopleAhead: 0,
          estimatedWaitSeconds: 0,
          predictedWaitMinutes: 0,
          baselineEstimatedWaitSeconds: 0,
          estimationSource: duration.source,
          effectiveServiceTimeSec: effectiveServiceSec,
          predictionModelVersion: null,
          predictionFallbackReason: null,
          predictionDisclaimer: defaultDisclaimer,
        })
      : null;

    return {
      queue,
      nowServing: nowServingDto,
      effectiveServiceTimeSec: effectiveServiceSec,
      estimationSource: queueWaitEstimate?.estimationSource ?? duration.source,
      queueWaitEstimate,
      tickets: hydratedTickets,
    };
  }

  async callNextTicket(queueId: string, staffUserId: string): Promise<TicketDetailDto> {
    const claimed = await this.withTransaction(async (session) => {
      const queue = this.assertFound(await queueRepository.findById(queueId, session), 'Queue');
      if (queue.status === 'CLOSED') {
        throw new AppError(
          'Cannot call next ticket on a CLOSED queue',
          409,
          'QUEUE_CLOSED'
        );
      }

      const now = new Date();
      const nextTicket = await ticketRepository.claimNextWaitingAtomic(queueId, now, session);
      if (!nextTicket) {
        throw new AppError('No waiting tickets in this queue', 404, 'NO_WAITING_TICKETS');
      }

      await queueEventRepository.recordEvent(
        {
          queueId,
          ticketId: nextTicket._id as Types.ObjectId,
          eventType: 'TICKET_CALLED',
          performedBy: staffUserId,
          metadata: { ticketNumber: nextTicket.ticketNumber },
        },
        session
      );

      return nextTicket;
    });

    mlClientService.invalidateQueuePredictionCache(queueId);
    const detail = await this.getTicketDetails(String(claimed._id));
    await emitTicketEvent('ticket_called', detail);
    return detail;
  }

  async startServing(ticketId: string, staffUserId: string): Promise<TicketDetailDto> {
    const updated = await this.withTransaction(async (session) => {
      const existing = this.assertFound(
        await ticketRepository.findById(ticketId, session),
        'Ticket'
      );
      assertValidTicketTransition(existing.status, 'SERVING');

      const now = new Date();
      const serving = await ticketRepository.transitionStatusAtomic(
        ticketId,
        ['CALLED'],
        { $set: { status: 'SERVING', servingStartedAt: now } },
        session
      );

      if (!serving) {
        throw new AppError(
          'Ticket could not transition to SERVING due to a concurrent state change',
          409,
          'INVALID_TICKET_TRANSITION'
        );
      }

      await queueEventRepository.recordEvent(
        {
          queueId: serving.queueId,
          ticketId: serving._id as Types.ObjectId,
          eventType: 'TICKET_SERVING',
          performedBy: staffUserId,
          metadata: { ticketNumber: serving.ticketNumber },
        },
        session
      );

      return serving;
    });

    mlClientService.invalidateQueuePredictionCache(String(updated.queueId));
    const detail = await this.getTicketDetails(String(updated._id));
    await emitTicketEvent('ticket_serving', detail);
    return detail;
  }

  async markServed(ticketId: string, staffUserId: string): Promise<TicketDetailDto> {
    const updated = await this.withTransaction(async (session) => {
      const existing = this.assertFound(
        await ticketRepository.findById(ticketId, session),
        'Ticket'
      );
      assertValidTicketTransition(existing.status, 'SERVED');

      const now = new Date();
      const served = await ticketRepository.transitionStatusAtomic(
        ticketId,
        ['SERVING'],
        { $set: { status: 'SERVED', servedAt: now } },
        session
      );

      if (!served) {
        throw new AppError(
          'Ticket could not transition to SERVED due to a concurrent state change',
          409,
          'INVALID_TICKET_TRANSITION'
        );
      }

      const startRef = existing.servingStartedAt ?? existing.calledAt ?? now;
      const waitingDuration = Math.max(
        0,
        Math.round((startRef.getTime() - existing.joinedAt.getTime()) / 1000)
      );
      const serviceDuration = Math.max(
        0,
        Math.round((now.getTime() - startRef.getTime()) / 1000)
      );

      await serviceHistoryRepository.create(
        {
          queueId: existing.queueId,
          ticketId: existing._id as Types.ObjectId,
          waitingDuration,
          serviceDuration,
          predictedWaitingDuration: existing.predictedWaitSeconds ?? null,
          predictionSource: existing.predictionSource ?? null,
          predictionModelVersion: existing.predictionModelVersion ?? null,
        },
        session
      );

      await waitTimeService.recalculateQueueRollingAverage(String(existing.queueId), session);

      await queueEventRepository.recordEvent(
        {
          queueId: existing.queueId,
          ticketId: existing._id as Types.ObjectId,
          eventType: 'TICKET_SERVED',
          performedBy: staffUserId,
          metadata: { waitingDuration, serviceDuration },
        },
        session
      );

      return served;
    });

    mlClientService.invalidateQueuePredictionCache(String(updated.queueId));
    const detail = await this.getTicketDetails(String(updated._id));
    await emitTicketEvent('ticket_served', detail);
    return detail;
  }

  private async simpleTransition(
    ticketId: string,
    actorId: string,
    expectedFrom: TicketStatus,
    targetStatus: TicketStatus,
    eventType: QueueEventType
  ): Promise<TicketDetailDto> {
    const updated = await this.withTransaction(async (session) => {
      const existing = this.assertFound(
        await ticketRepository.findById(ticketId, session),
        'Ticket'
      );
      assertValidTicketTransition(existing.status, targetStatus);

      const transitioned = await ticketRepository.transitionStatusAtomic(
        ticketId,
        [expectedFrom],
        { $set: { status: targetStatus } },
        session
      );

      if (!transitioned) {
        throw new AppError(
          `Ticket could not transition to ${targetStatus} due to a concurrent state change`,
          409,
          'INVALID_TICKET_TRANSITION'
        );
      }

      await queueEventRepository.recordEvent(
        {
          queueId: existing.queueId,
          ticketId: existing._id as Types.ObjectId,
          eventType,
          performedBy: actorId,
          metadata: { from: expectedFrom, to: targetStatus },
        },
        session
      );

      return transitioned;
    });

    mlClientService.invalidateQueuePredictionCache(String(updated.queueId));
    return this.getTicketDetails(String(updated._id));
  }

  async skipTicket(ticketId: string, staffUserId: string): Promise<TicketDetailDto> {
    const detail = await this.simpleTransition(
      ticketId,
      staffUserId,
      'CALLED',
      'SKIPPED',
      'TICKET_SKIPPED'
    );
    await emitTicketEvent('ticket_skipped', detail);
    return detail;
  }

  async markNoShow(ticketId: string, staffUserId: string): Promise<TicketDetailDto> {
    const detail = await this.simpleTransition(
      ticketId,
      staffUserId,
      'CALLED',
      'NO_SHOW',
      'TICKET_NO_SHOW'
    );
    await emitQueueUpdated(detail.queueId);
    return detail;
  }

  async cancelTicket(ticketId: string, actorId: string): Promise<TicketDetailDto> {
    const detail = await this.simpleTransition(
      ticketId,
      actorId,
      'WAITING',
      'CANCELLED',
      'TICKET_CANCELLED'
    );
    await emitTicketEvent('ticket_cancelled', detail);
    return detail;
  }
}

export const ticketService = new TicketService();
