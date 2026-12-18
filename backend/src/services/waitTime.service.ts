import type { ClientSession } from 'mongoose';
import { env } from '../config/env';
import type { TicketStatus } from '../constants/enums';
import { Queue, ServiceHistory } from '../models';
import { ticketRepository } from '../repositories';

export type EstimationSource = 'ROLLING_AVERAGE' | 'FALLBACK_DEFAULT';

export interface ServiceDurationEstimate {
  serviceTimeSec: number;
  source: EstimationSource;
  sampleCount: number;
}

export interface TicketPositionEstimate {
  queuePosition: number | null;
  peopleAhead: number | null;
  estimatedWaitSeconds: number;
  estimationSource: EstimationSource;
  effectiveServiceTimeSec: number;
}

export class WaitTimeService {
  async getEffectiveServiceDuration(
    queueId: string,
    queueDefaultSec?: number,
    session?: ClientSession
  ): Promise<ServiceDurationEstimate> {
    const recentRecords = await ServiceHistory.find({ queueId })
      .sort({ createdAt: -1 })
      .limit(env.rollingHistoryWindow)
      .select('serviceDuration')
      .session(session ?? null)
      .exec();

    if (recentRecords.length >= env.rollingHistoryMinSamples) {
      const total = recentRecords.reduce((sum, r) => sum + r.serviceDuration, 0);
      const meanSec = Math.max(10, Math.min(14400, Math.round(total / recentRecords.length)));
      return {
        serviceTimeSec: meanSec,
        source: 'ROLLING_AVERAGE',
        sampleCount: recentRecords.length,
      };
    }

    return {
      serviceTimeSec: queueDefaultSec || env.defaultFallbackServiceTimeSec,
      source: 'FALLBACK_DEFAULT',
      sampleCount: recentRecords.length,
    };
  }

  async recalculateQueueRollingAverage(
    queueId: string,
    session?: ClientSession
  ): Promise<void> {
    const estimate = await this.getEffectiveServiceDuration(queueId, undefined, session);
    if (estimate.source === 'ROLLING_AVERAGE') {
      await Queue.updateOne(
        { _id: queueId },
        { $set: { averageServiceTime: estimate.serviceTimeSec } },
        { session }
      ).exec();
    }
  }

  async computeTicketEstimate(
    ticket: { queueId: string; ticketNumber: number; status: TicketStatus },
    queueDefaultSec?: number,
    session?: ClientSession
  ): Promise<TicketPositionEstimate> {
    const duration = await this.getEffectiveServiceDuration(
      ticket.queueId,
      queueDefaultSec,
      session
    );

    if (ticket.status === 'CALLED' || ticket.status === 'SERVING') {
      return {
        queuePosition: 0,
        peopleAhead: 0,
        estimatedWaitSeconds: 0,
        estimationSource: duration.source,
        effectiveServiceTimeSec: duration.serviceTimeSec,
      };
    }

    if (ticket.status !== 'WAITING') {
      return {
        queuePosition: null,
        peopleAhead: null,
        estimatedWaitSeconds: 0,
        estimationSource: duration.source,
        effectiveServiceTimeSec: duration.serviceTimeSec,
      };
    }

    const [waitingAhead, inProgressCount] = await Promise.all([
      ticketRepository.countWaitingAhead(ticket.queueId, ticket.ticketNumber, session),
      ticketRepository.countActiveInProgress(ticket.queueId, session),
    ]);

    const peopleAhead = waitingAhead + inProgressCount;
    return {
      queuePosition: peopleAhead + 1,
      peopleAhead,
      estimatedWaitSeconds: peopleAhead * duration.serviceTimeSec,
      estimationSource: duration.source,
      effectiveServiceTimeSec: duration.serviceTimeSec,
    };
  }
}

export const waitTimeService = new WaitTimeService();
