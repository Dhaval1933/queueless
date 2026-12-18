import type { ClientSession } from 'mongoose';
import { env } from '../config/env';
import type { TicketStatus } from '../constants/enums';
import { BusinessStaff, Queue, ServiceHistory } from '../models';
import { ticketRepository } from '../repositories';
import {
  mlClientService,
  type BaselineEstimationSource,
  type MlEstimationSource,
  type MlFallbackReason,
} from './mlClient.service';

export type EstimationSource = MlEstimationSource;

export interface ServiceDurationEstimate {
  serviceTimeSec: number;
  source: BaselineEstimationSource;
  sampleCount: number;
}

export interface TicketPositionEstimate {
  queuePosition: number | null;
  peopleAhead: number | null;
  estimatedWaitSeconds: number;
  predictedWaitMinutes: number;
  baselineWaitSeconds: number;
  estimationSource: EstimationSource;
  effectiveServiceTimeSec: number;
  predictionModelVersion: string | null;
  predictionFallbackReason: MlFallbackReason;
  isEstimate: boolean;
  predictionDisclaimer: string;
}

export interface QueueWaitEstimateDto {
  queueId: string;
  queueName: string;
  queueCategory: string;
  waitingCount: number;
  inProgressCount: number;
  peopleAheadForNewJoin: number;
  activeStaffCount: number;
  effectiveServiceTimeSec: number;
  estimatedWaitSeconds: number;
  predictedWaitMinutes: number;
  baselineWaitSeconds: number;
  estimationSource: EstimationSource;
  isMlPrediction: boolean;
  isEstimate: true;
  cached: boolean;
  modelVersion: string | null;
  modelType: string | null;
  fallbackReason: MlFallbackReason;
  disclaimer: string;
}

const DEFAULT_DISCLAIMER =
  'Estimate only — predicted waiting times are statistical forecasts and may vary based on live service complexity.';

/**
 * Infers one of the 7 trained ML queue categories purely from non-PII queue/business labels.
 */
export function inferQueueCategory(
  queueName: string,
  queueDescription = '',
  businessName = ''
): string {
  const haystack = `${queueName} ${queueDescription} ${businessName}`.toLowerCase();

  if (/(clinic|hospital|doctor|medical|health|dental|pharmacy|triage|lab)/.test(haystack)) {
    return 'HEALTHCARE';
  }
  if (/(bank|teller|loan|finance|credit|mortgage|branch)/.test(haystack)) {
    return 'BANKING';
  }
  if (/(gov|dmv|municipal|passport|visa|license|permit|registry|citizen)/.test(haystack)) {
    return 'GOVERNMENT';
  }
  if (/(retail|store|checkout|pickup|shop|salon|order|grocery|return)/.test(haystack)) {
    return 'RETAIL';
  }
  if (/(telecom|mobile|sim|carrier|broadband|internet|fiber)/.test(haystack)) {
    return 'TELECOM';
  }
  if (/(university|college|campus|registrar|tuition|advisor|admission|school)/.test(haystack)) {
    return 'EDUCATION';
  }
  return 'GENERAL';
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

  /**
   * Collects strictly anonymized operational inputs for ML inference (zero customer PII).
   */
  async getQueueMlContext(
    queueId: string,
    queueMeta?: {
      name?: string;
      description?: string;
      averageServiceTime?: number;
      businessName?: string;
    }
  ): Promise<{
    queueCategory: string;
    activeStaffCount: number;
    duration: ServiceDurationEstimate;
    historicalAvgServiceDurationMin: number;
    recentAvgWaitingDurationMin: number | null;
  }> {
    let resolvedMeta = queueMeta;
    if (!resolvedMeta?.name) {
      const queueDoc = await Queue.findById(queueId)
        .populate('businessId', 'name')
        .select('name description averageServiceTime businessId')
        .exec();
      const bizName =
        queueDoc?.businessId && typeof queueDoc.businessId === 'object' && 'name' in queueDoc.businessId
          ? String((queueDoc.businessId as { name: string }).name)
          : '';
      resolvedMeta = {
        name: queueDoc?.name ?? '',
        description: queueDoc?.description ?? '',
        averageServiceTime: queueDoc?.averageServiceTime,
        businessName: bizName,
      };
    }

    const [staffCount, duration, recentWaitRecords] = await Promise.all([
      BusinessStaff.countDocuments({ assignedQueues: queueId }).exec(),
      this.getEffectiveServiceDuration(queueId, resolvedMeta.averageServiceTime),
      ServiceHistory.find({ queueId })
        .sort({ createdAt: -1 })
        .limit(5)
        .select('waitingDuration')
        .exec(),
    ]);

    const activeStaffCount = Math.max(1, staffCount);
    const historicalAvgServiceDurationMin = Number((duration.serviceTimeSec / 60).toFixed(2));
    const recentAvgWaitingDurationMin =
      recentWaitRecords.length > 0
        ? Number(
            (
              recentWaitRecords.reduce((sum, rec) => sum + rec.waitingDuration, 0) /
              recentWaitRecords.length /
              60
            ).toFixed(2)
          )
        : null;

    return {
      queueCategory: inferQueueCategory(
        resolvedMeta.name ?? '',
        resolvedMeta.description ?? '',
        resolvedMeta.businessName ?? ''
      ),
      activeStaffCount,
      duration,
      historicalAvgServiceDurationMin,
      recentAvgWaitingDurationMin,
    };
  }

  /**
   * Computes baseline position estimate without external HTTP I/O (safe inside transactions).
   */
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
        predictedWaitMinutes: 0,
        baselineWaitSeconds: 0,
        estimationSource: duration.source,
        effectiveServiceTimeSec: duration.serviceTimeSec,
        predictionModelVersion: null,
        predictionFallbackReason: null,
        isEstimate: true,
        predictionDisclaimer: DEFAULT_DISCLAIMER,
      };
    }

    if (ticket.status !== 'WAITING') {
      return {
        queuePosition: null,
        peopleAhead: null,
        estimatedWaitSeconds: 0,
        predictedWaitMinutes: 0,
        baselineWaitSeconds: 0,
        estimationSource: duration.source,
        effectiveServiceTimeSec: duration.serviceTimeSec,
        predictionModelVersion: null,
        predictionFallbackReason: null,
        isEstimate: true,
        predictionDisclaimer: DEFAULT_DISCLAIMER,
      };
    }

    const [waitingAhead, inProgressCount] = await Promise.all([
      ticketRepository.countWaitingAhead(ticket.queueId, ticket.ticketNumber, session),
      ticketRepository.countActiveInProgress(ticket.queueId, session),
    ]);

    const peopleAhead = waitingAhead + inProgressCount;
    const baselineWaitSeconds = peopleAhead * duration.serviceTimeSec;

    return {
      queuePosition: peopleAhead + 1,
      peopleAhead,
      estimatedWaitSeconds: baselineWaitSeconds,
      predictedWaitMinutes: Number((baselineWaitSeconds / 60).toFixed(2)),
      baselineWaitSeconds,
      estimationSource: duration.source,
      effectiveServiceTimeSec: duration.serviceTimeSec,
      predictionModelVersion: null,
      predictionFallbackReason: null,
      isEstimate: true,
      predictionDisclaimer: DEFAULT_DISCLAIMER,
    };
  }

  /**
   * Computes live ML waiting-time prediction (with timeout + baseline fallback)
   * for a hydrated ticket outside transactions.
   */
  async computeTicketEstimateWithMl(
    ticket: { queueId: string; ticketNumber: number; status: TicketStatus },
    queueMeta?: {
      name?: string;
      description?: string;
      averageServiceTime?: number;
      businessName?: string;
    }
  ): Promise<TicketPositionEstimate> {
    const baseline = await this.computeTicketEstimate(
      ticket,
      queueMeta?.averageServiceTime
    );

    if (ticket.status !== 'WAITING' || baseline.peopleAhead === null) {
      return baseline;
    }

    const mlCtx = await this.getQueueMlContext(ticket.queueId, queueMeta);
    const now = new Date();
    const pythonDayOfWeek = (now.getDay() + 6) % 7;

    const mlResult = await mlClientService.predictWaitTimeWithFallback({
      queueId: ticket.queueId,
      request: {
        people_ahead: baseline.peopleAhead,
        hour_of_day: now.getHours(),
        day_of_week: pythonDayOfWeek,
        queue_category: mlCtx.queueCategory,
        active_staff_count: mlCtx.activeStaffCount,
        historical_avg_service_duration_min: mlCtx.historicalAvgServiceDurationMin,
        recent_avg_waiting_duration_min: mlCtx.recentAvgWaitingDurationMin,
      },
      baselineSeconds: baseline.baselineWaitSeconds,
      baselineSource: mlCtx.duration.source,
    });

    return {
      ...baseline,
      estimatedWaitSeconds: mlResult.estimatedWaitSeconds,
      predictedWaitMinutes: mlResult.predictedWaitMinutes,
      estimationSource: mlResult.estimationSource,
      predictionModelVersion: mlResult.modelVersion,
      predictionFallbackReason: mlResult.fallbackReason,
      isEstimate: true,
      predictionDisclaimer: mlResult.disclaimer,
    };
  }

  /**
   * Computes queue-wide wait prediction for a prospective/next customer joining `queueId`.
   */
  async computeQueueWaitEstimate(queueId: string): Promise<QueueWaitEstimateDto | null> {
    const queue = await Queue.findById(queueId)
      .populate('businessId', 'name')
      .select('name description averageServiceTime businessId')
      .exec();

    if (!queue) {
      return null;
    }

    const businessName =
      queue.businessId && typeof queue.businessId === 'object' && 'name' in queue.businessId
        ? String((queue.businessId as { name: string }).name)
        : '';

    const [waitingCount, inProgressCount, mlCtx] = await Promise.all([
      ticketRepository.countWaitingAhead(queueId, Number.MAX_SAFE_INTEGER),
      ticketRepository.countActiveInProgress(queueId),
      this.getQueueMlContext(queueId, {
        name: queue.name,
        description: queue.description,
        averageServiceTime: queue.averageServiceTime,
        businessName,
      }),
    ]);

    const peopleAheadForNewJoin = waitingCount + inProgressCount;
    const baselineWaitSeconds = peopleAheadForNewJoin * mlCtx.duration.serviceTimeSec;
    const now = new Date();
    const pythonDayOfWeek = (now.getDay() + 6) % 7;

    const mlResult = await mlClientService.predictWaitTimeWithFallback({
      queueId,
      request: {
        people_ahead: peopleAheadForNewJoin,
        hour_of_day: now.getHours(),
        day_of_week: pythonDayOfWeek,
        queue_category: mlCtx.queueCategory,
        active_staff_count: mlCtx.activeStaffCount,
        historical_avg_service_duration_min: mlCtx.historicalAvgServiceDurationMin,
        recent_avg_waiting_duration_min: mlCtx.recentAvgWaitingDurationMin,
      },
      baselineSeconds: baselineWaitSeconds,
      baselineSource: mlCtx.duration.source,
    });

    return {
      queueId,
      queueName: queue.name,
      queueCategory: mlCtx.queueCategory,
      waitingCount,
      inProgressCount,
      peopleAheadForNewJoin,
      activeStaffCount: mlCtx.activeStaffCount,
      effectiveServiceTimeSec: mlCtx.duration.serviceTimeSec,
      estimatedWaitSeconds: mlResult.estimatedWaitSeconds,
      predictedWaitMinutes: mlResult.predictedWaitMinutes,
      baselineWaitSeconds,
      estimationSource: mlResult.estimationSource,
      isMlPrediction: mlResult.isMlPrediction,
      isEstimate: true,
      cached: mlResult.cached,
      modelVersion: mlResult.modelVersion,
      modelType: mlResult.modelType,
      fallbackReason: mlResult.fallbackReason,
      disclaimer: mlResult.disclaimer,
    };
  }
}

export const waitTimeService = new WaitTimeService();
