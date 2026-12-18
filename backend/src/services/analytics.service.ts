import mongoose from 'mongoose';
import { AppError } from '../middleware/errorHandler';
import { Business, BusinessStaff, Queue, ServiceHistory, Ticket } from '../models';
import { BaseService } from './base.service';
import {
  computePeakHourAnalysis,
  computeRatePct,
  computeStaffRecommendations,
  computeUtilizationPct,
  formatAnalyticsCsv,
  type BusinessAnalyticsDashboardDto,
  type DailyTrafficPoint,
  type HourlyTrafficPoint,
  type RawHeatmapBucket,
} from './biAnalytics';
import { mlClientService } from './mlClient.service';
import { waitTimeService } from './waitTime.service';

export interface BusinessBiQueryOptions {
  queueId?: string;
  startDate?: Date;
  endDate?: Date;
  days?: number;
}

export interface HourlyWaitComparisonPoint {
  hour: string;
  actualWaitMin: number;
  predictedWaitMin: number | null;
  sampleCount: number;
}

export interface WaitAccuracyRecordDto {
  id: string;
  recordedAt: string;
  actualWaitMin: number;
  predictedWaitMin: number | null;
  serviceDurationMin: number;
  predictionSource: string | null;
  predictionModelVersion: string | null;
}

export class AnalyticsService extends BaseService {
  async getMlStatus() {
    return mlClientService.getMlServiceStatus();
  }

  async getQueueWaitAccuracy(queueId: string, days = 30) {
    const queue = this.assertFound(
      await Queue.findById(queueId).select('name status averageServiceTime businessId').exec(),
      'Queue'
    );

    const safeDays = [7, 30, 90].includes(days) ? days : 30;
    const since = new Date(Date.now() - safeDays * 24 * 60 * 60 * 1000);
    const queueObjId = new mongoose.Types.ObjectId(queueId);

    const [historyRecords, outcomeAgg, liveEstimate] = await Promise.all([
      ServiceHistory.find({
        queueId: queueObjId,
        createdAt: { $gte: since },
      })
        .sort({ createdAt: -1 })
        .limit(500)
        .exec(),
      Ticket.aggregate<{ _id: string; count: number }>([
        { $match: { queueId: queueObjId, createdAt: { $gte: since } } },
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]).exec(),
      waitTimeService.computeQueueWaitEstimate(queueId),
    ]);

    const totalServedRecords = historyRecords.length;
    const actualSumSec = historyRecords.reduce((sum, rec) => sum + rec.waitingDuration, 0);
    const actualAvgWaitMin =
      totalServedRecords > 0
        ? Number((actualSumSec / totalServedRecords / 60).toFixed(2))
        : null;

    const evaluatedRecords = historyRecords.filter(
      (rec) =>
        typeof rec.predictedWaitingDuration === 'number' &&
        Number.isFinite(rec.predictedWaitingDuration)
    );

    let predictedAvgWaitMin: number | null = null;
    let maeMinutes: number | null = null;
    let rmseMinutes: number | null = null;

    if (evaluatedRecords.length > 0) {
      const predSumSec = evaluatedRecords.reduce(
        (sum, rec) => sum + (rec.predictedWaitingDuration ?? 0),
        0
      );
      predictedAvgWaitMin = Number((predSumSec / evaluatedRecords.length / 60).toFixed(2));

      const absErrorSumMin = evaluatedRecords.reduce((sum, rec) => {
        const errMin = Math.abs(rec.waitingDuration - (rec.predictedWaitingDuration ?? 0)) / 60;
        return sum + errMin;
      }, 0);
      const sqErrorSumMin = evaluatedRecords.reduce((sum, rec) => {
        const errMin = (rec.waitingDuration - (rec.predictedWaitingDuration ?? 0)) / 60;
        return sum + errMin * errMin;
      }, 0);

      maeMinutes = Number((absErrorSumMin / evaluatedRecords.length).toFixed(2));
      rmseMinutes = Number(Math.sqrt(sqErrorSumMin / evaluatedRecords.length).toFixed(2));
    }

    // Group real completed ServiceHistory records by hour-of-day
    const hourlyBuckets = new Map<
      number,
      { actualSecSum: number; count: number; predSecSum: number; predCount: number }
    >();

    for (const rec of historyRecords) {
      const hr = new Date(rec.createdAt).getHours();
      const bucket = hourlyBuckets.get(hr) ?? {
        actualSecSum: 0,
        count: 0,
        predSecSum: 0,
        predCount: 0,
      };
      bucket.actualSecSum += rec.waitingDuration;
      bucket.count += 1;
      if (
        typeof rec.predictedWaitingDuration === 'number' &&
        Number.isFinite(rec.predictedWaitingDuration)
      ) {
        bucket.predSecSum += rec.predictedWaitingDuration;
        bucket.predCount += 1;
      }
      hourlyBuckets.set(hr, bucket);
    }

    const hourlyTrends: HourlyWaitComparisonPoint[] = Array.from(hourlyBuckets.entries())
      .sort(([hrA], [hrB]) => hrA - hrB)
      .map(([hr, b]) => ({
        hour: `${String(hr).padStart(2, '0')}:00`,
        actualWaitMin: Number((b.actualSecSum / b.count / 60).toFixed(2)),
        predictedWaitMin:
          b.predCount > 0 ? Number((b.predSecSum / b.predCount / 60).toFixed(2)) : null,
        sampleCount: b.count,
      }));

    const outcomeCounts: Record<string, number> = {};
    for (const row of outcomeAgg) {
      outcomeCounts[row._id] = row.count;
    }

    const outcomeBreakdown = [
      { name: 'Served', value: outcomeCounts.SERVED ?? 0, color: '#059669' },
      { name: 'Cancelled', value: outcomeCounts.CANCELLED ?? 0, color: '#64748B' },
      { name: 'Skipped', value: outcomeCounts.SKIPPED ?? 0, color: '#D97706' },
      { name: 'No-Show', value: outcomeCounts.NO_SHOW ?? 0, color: '#E11D48' },
    ];

    const recentRecords: WaitAccuracyRecordDto[] = historyRecords.slice(0, 20).map((rec) => ({
      id: String(rec._id),
      recordedAt: new Date(rec.createdAt).toISOString(),
      actualWaitMin: Number((rec.waitingDuration / 60).toFixed(2)),
      predictedWaitMin:
        typeof rec.predictedWaitingDuration === 'number'
          ? Number((rec.predictedWaitingDuration / 60).toFixed(2))
          : null,
      serviceDurationMin: Number((rec.serviceDuration / 60).toFixed(2)),
      predictionSource: rec.predictionSource ?? null,
      predictionModelVersion: rec.predictionModelVersion ?? null,
    }));

    return {
      queue: {
        id: String(queue._id),
        name: queue.name,
        status: queue.status,
        averageServiceTime: queue.averageServiceTime,
      },
      days: safeDays,
      liveEstimate,
      summary: {
        totalServedRecords,
        evaluatedPredictionCount: evaluatedRecords.length,
        actualAvgWaitMin,
        predictedAvgWaitMin,
        maeMinutes,
        rmseMinutes,
        hasOperationalData: totalServedRecords > 0,
      },
      hourlyTrends,
      outcomeBreakdown,
      recentRecords,
    };
  }

  async getBusinessAnalyticsDashboard(
    businessId: string,
    options: BusinessBiQueryOptions = {}
  ): Promise<BusinessAnalyticsDashboardDto> {
    const business = this.assertFound(
      await Business.findById(businessId).select('name').exec(),
      'Business'
    );

    const allQueues = await Queue.find({ businessId })
      .select('name status averageServiceTime')
      .sort({ createdAt: 1 })
      .exec();

    let scopedQueueName: string | null = null;
    let scopedQueues = allQueues;

    if (options.queueId) {
      if (!mongoose.Types.ObjectId.isValid(options.queueId)) {
        throw new AppError('Invalid queueId filter', 400, 'INVALID_IDENTIFIER');
      }
      const match = allQueues.find((q) => String(q._id) === options.queueId);
      if (!match) {
        throw new AppError(
          'Selected queue does not belong to this business',
          403,
          'CROSS_BUSINESS_FORBIDDEN'
        );
      }
      scopedQueues = [match];
      scopedQueueName = match.name;
    }

    const now = new Date();
    const safeDays = options.days && options.days > 0 ? Math.min(365, options.days) : 30;
    const endDate = options.endDate ?? now;
    const startDate =
      options.startDate ?? new Date(endDate.getTime() - safeDays * 24 * 60 * 60 * 1000);

    if (startDate > endDate) {
      throw new AppError('startDate cannot be after endDate', 400, 'VALIDATION_ERROR');
    }

    const queueObjectIds = scopedQueues.map((q) => q._id as mongoose.Types.ObjectId);
    const defaultAvgServiceSec =
      scopedQueues.length > 0
        ? Math.round(
            scopedQueues.reduce((sum, q) => sum + q.averageServiceTime, 0) / scopedQueues.length
          )
        : 300;

    if (queueObjectIds.length === 0) {
      const emptyPeak = computePeakHourAnalysis({
        hourlyTraffic: [],
        heatmapBuckets: [],
        observedDays: 0,
        observedTickets: 0,
        avgServiceDurationSec: defaultAvgServiceSec,
        activeStaffCount: 1,
      });

      return {
        business: { id: String(business._id), name: business.name },
        filters: {
          queueId: options.queueId ?? null,
          queueName: scopedQueueName,
          startDate: startDate.toISOString(),
          endDate: endDate.toISOString(),
          observedDays: 0,
        },
        queues: [],
        summary: {
          totalTickets: 0,
          totalServed: 0,
          totalWaitingNow: 0,
          totalCancelled: 0,
          totalNoShow: 0,
          totalSkipped: 0,
          avgWaitingTimeMin: null,
          avgServiceDurationMin: null,
          queueUtilizationPct: 0,
          cancellationRatePct: 0,
          noShowRatePct: 0,
          evaluatedPredictionCount: 0,
          actualAvgWaitMin: null,
          predictedAvgWaitMin: null,
          maeMinutes: null,
          rmseMinutes: null,
          activeStaffCount: 1,
        },
        hourlyTraffic: [],
        dailyTraffic: [],
        outcomeBreakdown: [],
        peakHours: emptyPeak.peakHours,
        heatmap: emptyPeak.heatmap,
        forecast: emptyPeak.forecast,
        staffRecommendations: [],
      };
    }

    const recentSevenStart = new Date(
      Math.max(startDate.getTime(), endDate.getTime() - 7 * 24 * 60 * 60 * 1000)
    );

    const [staffMembers, waitingNowCount, ticketFacetRes, historyFacetRes] = await Promise.all([
      BusinessStaff.countDocuments({
        businessId: new mongoose.Types.ObjectId(businessId),
        assignedQueues: { $in: queueObjectIds },
      }).exec(),
      Ticket.countDocuments({
        queueId: { $in: queueObjectIds },
        status: 'WAITING',
      }).exec(),
      Ticket.aggregate<{
        statusCounts: Array<{ _id: string; count: number }>;
        hourlyArrivals: Array<{ _id: number; arrivals: number; served: number }>;
        recentHourly: Array<{ _id: number; count: number }>;
        dailyTraffic: Array<{
          _id: string;
          arrivals: number;
          served: number;
          cancelled: number;
          noShow: number;
        }>;
        heatmap: Array<{ _id: { dayOfWeek: number; hour: number }; count: number }>;
        distinctDays: Array<{ count: number }>;
      }>([
        {
          $match: {
            queueId: { $in: queueObjectIds },
            joinedAt: { $gte: startDate, $lte: endDate },
          },
        },
        {
          $facet: {
            statusCounts: [{ $group: { _id: '$status', count: { $sum: 1 } } }],
            hourlyArrivals: [
              {
                $group: {
                  _id: { $hour: '$joinedAt' },
                  arrivals: { $sum: 1 },
                  served: { $sum: { $cond: [{ $eq: ['$status', 'SERVED'] }, 1, 0] } },
                },
              },
              { $sort: { _id: 1 } },
            ],
            recentHourly: [
              { $match: { joinedAt: { $gte: recentSevenStart, $lte: endDate } } },
              { $group: { _id: { $hour: '$joinedAt' }, count: { $sum: 1 } } },
            ],
            dailyTraffic: [
              {
                $group: {
                  _id: { $dateToString: { format: '%Y-%m-%d', date: '$joinedAt' } },
                  arrivals: { $sum: 1 },
                  served: { $sum: { $cond: [{ $eq: ['$status', 'SERVED'] }, 1, 0] } },
                  cancelled: { $sum: { $cond: [{ $eq: ['$status', 'CANCELLED'] }, 1, 0] } },
                  noShow: { $sum: { $cond: [{ $eq: ['$status', 'NO_SHOW'] }, 1, 0] } },
                },
              },
              { $sort: { _id: 1 } },
            ],
            heatmap: [
              {
                $group: {
                  _id: {
                    dayOfWeek: { $dayOfWeek: '$joinedAt' },
                    hour: { $hour: '$joinedAt' },
                  },
                  count: { $sum: 1 },
                },
              },
            ],
            distinctDays: [
              { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$joinedAt' } } } },
              { $count: 'count' },
            ],
          },
        },
      ]).exec(),
      ServiceHistory.aggregate<{
        summaryStats: Array<{
          count: number;
          avgWaitSec: number;
          avgServiceSec: number;
          totalServiceSec: number;
          evalCount: number;
          actualEvalWaitSum: number;
          predWaitSum: number;
          absErrSum: number;
          sqErrSum: number;
        }>;
        hourlyPerformance: Array<{
          _id: number;
          avgWaitSec: number;
          avgServiceSec: number;
          avgPredWaitSec: number | null;
          count: number;
        }>;
        dailyWaits: Array<{ _id: string; avgWaitSec: number }>;
        heatmapWaits: Array<{
          _id: { dayOfWeek: number; hour: number };
          avgWaitSec: number;
        }>;
      }>([
        {
          $match: {
            queueId: { $in: queueObjectIds },
            createdAt: { $gte: startDate, $lte: endDate },
          },
        },
        {
          $facet: {
            summaryStats: [
              {
                $group: {
                  _id: null,
                  count: { $sum: 1 },
                  avgWaitSec: { $avg: '$waitingDuration' },
                  avgServiceSec: { $avg: '$serviceDuration' },
                  totalServiceSec: { $sum: '$serviceDuration' },
                  evalCount: {
                    $sum: {
                      $cond: [{ $ne: ['$predictedWaitingDuration', null] }, 1, 0],
                    },
                  },
                  actualEvalWaitSum: {
                    $sum: {
                      $cond: [
                        { $ne: ['$predictedWaitingDuration', null] },
                        '$waitingDuration',
                        0,
                      ],
                    },
                  },
                  predWaitSum: {
                    $sum: { $ifNull: ['$predictedWaitingDuration', 0] },
                  },
                  absErrSum: {
                    $sum: {
                      $cond: [
                        { $ne: ['$predictedWaitingDuration', null] },
                        { $abs: { $subtract: ['$waitingDuration', '$predictedWaitingDuration'] } },
                        0,
                      ],
                    },
                  },
                  sqErrSum: {
                    $sum: {
                      $cond: [
                        { $ne: ['$predictedWaitingDuration', null] },
                        {
                          $pow: [
                            { $subtract: ['$waitingDuration', '$predictedWaitingDuration'] },
                            2,
                          ],
                        },
                        0,
                      ],
                    },
                  },
                },
              },
            ],
            hourlyPerformance: [
              {
                $group: {
                  _id: { $hour: '$createdAt' },
                  avgWaitSec: { $avg: '$waitingDuration' },
                  avgServiceSec: { $avg: '$serviceDuration' },
                  avgPredWaitSec: { $avg: '$predictedWaitingDuration' },
                  count: { $sum: 1 },
                },
              },
              { $sort: { _id: 1 } },
            ],
            dailyWaits: [
              {
                $group: {
                  _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
                  avgWaitSec: { $avg: '$waitingDuration' },
                },
              },
            ],
            heatmapWaits: [
              {
                $group: {
                  _id: {
                    dayOfWeek: { $dayOfWeek: '$createdAt' },
                    hour: { $hour: '$createdAt' },
                  },
                  avgWaitSec: { $avg: '$waitingDuration' },
                },
              },
            ],
          },
        },
      ]).exec(),
    ]);

    const activeStaffCount = Math.max(1, staffMembers);
    const ticketFacet = ticketFacetRes[0] ?? {
      statusCounts: [],
      hourlyArrivals: [],
      recentHourly: [],
      dailyTraffic: [],
      heatmap: [],
      distinctDays: [],
    };
    const historyFacet = historyFacetRes[0] ?? {
      summaryStats: [],
      hourlyPerformance: [],
      dailyWaits: [],
      heatmapWaits: [],
    };

    const statusMap: Record<string, number> = {};
    for (const row of ticketFacet.statusCounts) {
      statusMap[row._id] = row.count;
    }

    const totalTickets = Object.values(statusMap).reduce((sum, n) => sum + n, 0);
    const totalServed = statusMap.SERVED ?? 0;
    const totalCancelled = statusMap.CANCELLED ?? 0;
    const totalNoShow = statusMap.NO_SHOW ?? 0;
    const totalSkipped = statusMap.SKIPPED ?? 0;
    const observedDays = ticketFacet.distinctDays[0]?.count ?? 0;

    const stats = historyFacet.summaryStats[0];
    const avgWaitMin =
      stats && stats.count > 0 ? Number((stats.avgWaitSec / 60).toFixed(2)) : null;
    const avgServiceSec =
      stats && stats.count > 0 ? stats.avgServiceSec : defaultAvgServiceSec;
    const avgServiceMin =
      stats && stats.count > 0 ? Number((stats.avgServiceSec / 60).toFixed(2)) : null;

    const evaluatedPredictionCount = stats?.evalCount ?? 0;
    const actualAvgWaitMin =
      evaluatedPredictionCount > 0 && stats
        ? Number((stats.actualEvalWaitSum / evaluatedPredictionCount / 60).toFixed(2))
        : avgWaitMin;
    const predictedAvgWaitMin =
      evaluatedPredictionCount > 0 && stats
        ? Number((stats.predWaitSum / evaluatedPredictionCount / 60).toFixed(2))
        : null;
    const maeMinutes =
      evaluatedPredictionCount > 0 && stats
        ? Number((stats.absErrSum / evaluatedPredictionCount / 60).toFixed(2))
        : null;
    const rmseMinutes =
      evaluatedPredictionCount > 0 && stats
        ? Number((Math.sqrt(stats.sqErrSum / evaluatedPredictionCount) / 60).toFixed(2))
        : null;

    const hourlyPerfMap = new Map(historyFacet.hourlyPerformance.map((h) => [h._id, h]));
    const hourlyArrivalMap = new Map(ticketFacet.hourlyArrivals.map((h) => [h._id, h]));
    const allHourNums = Array.from(
      new Set<number>([...hourlyArrivalMap.keys(), ...hourlyPerfMap.keys()])
    ).sort((a, b) => a - b);

    const safeDayDivisor = Math.max(1, observedDays);
    const hourlyTraffic: HourlyTrafficPoint[] = allHourNums.map((hourNum) => {
      const arr = hourlyArrivalMap.get(hourNum);
      const perf = hourlyPerfMap.get(hourNum);
      return {
        hourNum,
        hour: `${String(hourNum).padStart(2, '0')}:00`,
        arrivals: arr?.arrivals ?? 0,
        avgArrivalsPerDay: Number(((arr?.arrivals ?? 0) / safeDayDivisor).toFixed(1)),
        served: arr?.served ?? 0,
        actualWaitMin: perf ? Number((perf.avgWaitSec / 60).toFixed(2)) : null,
        predictedWaitMin:
          perf?.avgPredWaitSec !== null && perf?.avgPredWaitSec !== undefined
            ? Number((perf.avgPredWaitSec / 60).toFixed(2))
            : null,
        avgServiceMin: perf ? Number((perf.avgServiceSec / 60).toFixed(2)) : null,
      };
    });

    const dailyWaitMap = new Map(historyFacet.dailyWaits.map((d) => [d._id, d.avgWaitSec]));
    const dailyTraffic: DailyTrafficPoint[] = ticketFacet.dailyTraffic.map((d) => {
      const waitSec = dailyWaitMap.get(d._id);
      return {
        date: d._id,
        arrivals: d.arrivals,
        served: d.served,
        cancelled: d.cancelled,
        noShow: d.noShow,
        avgWaitMin: waitSec !== undefined ? Number((waitSec / 60).toFixed(2)) : null,
      };
    });

    const activeHourSlotCount = Math.max(1, allHourNums.length) * Math.max(1, observedDays);
    const queueUtilizationPct = computeUtilizationPct(
      stats?.totalServiceSec ?? 0,
      activeStaffCount,
      activeHourSlotCount
    );

    const heatmapWaitMap = new Map(
      historyFacet.heatmapWaits.map((w) => [`${w._id.dayOfWeek}-${w._id.hour}`, w.avgWaitSec])
    );
    const heatmapBuckets: RawHeatmapBucket[] = ticketFacet.heatmap.map((cell) => ({
      mongoDayOfWeek: cell._id.dayOfWeek,
      hourNum: cell._id.hour,
      count: cell.count,
      avgWaitSec: heatmapWaitMap.get(`${cell._id.dayOfWeek}-${cell._id.hour}`) ?? null,
    }));

    const recentWeekHourlyCounts = new Map<number, number>(
      ticketFacet.recentHourly.map((r) => [r._id, r.count])
    );

    const peakAnalysis = computePeakHourAnalysis({
      hourlyTraffic,
      heatmapBuckets,
      observedDays,
      observedTickets: totalTickets,
      avgServiceDurationSec: avgServiceSec,
      activeStaffCount,
      recentWeekHourlyCounts,
    });

    const staffRecommendations = computeStaffRecommendations({
      hourlyTraffic,
      avgServiceDurationSec: avgServiceSec,
      currentStaffCount: activeStaffCount,
      forecast: peakAnalysis.forecast,
    });

    const terminalTotal = totalServed + totalCancelled + totalSkipped + totalNoShow;
    const outcomeBreakdown =
      terminalTotal > 0
        ? [
            {
              name: 'Served',
              value: Math.round((totalServed / terminalTotal) * 100),
              count: totalServed,
              color: '#059669',
            },
            {
              name: 'Cancelled',
              value: Math.round((totalCancelled / terminalTotal) * 100),
              count: totalCancelled,
              color: '#64748B',
            },
            {
              name: 'Skipped',
              value: Math.round((totalSkipped / terminalTotal) * 100),
              count: totalSkipped,
              color: '#D97706',
            },
            {
              name: 'No-Show',
              value: Math.round((totalNoShow / terminalTotal) * 100),
              count: totalNoShow,
              color: '#E11D48',
            },
          ]
        : [];

    return {
      business: { id: String(business._id), name: business.name },
      filters: {
        queueId: options.queueId ?? null,
        queueName: scopedQueueName,
        startDate: startDate.toISOString(),
        endDate: endDate.toISOString(),
        observedDays,
      },
      queues: allQueues.map((q) => ({
        id: String(q._id),
        name: q.name,
        status: q.status,
        averageServiceTime: q.averageServiceTime,
      })),
      summary: {
        totalTickets,
        totalServed,
        totalWaitingNow: waitingNowCount,
        totalCancelled,
        totalNoShow,
        totalSkipped,
        avgWaitingTimeMin: avgWaitMin,
        avgServiceDurationMin: avgServiceMin,
        queueUtilizationPct,
        cancellationRatePct: computeRatePct(totalCancelled, totalTickets),
        noShowRatePct: computeRatePct(totalNoShow, totalTickets),
        evaluatedPredictionCount,
        actualAvgWaitMin,
        predictedAvgWaitMin,
        maeMinutes,
        rmseMinutes,
        activeStaffCount,
      },
      hourlyTraffic,
      dailyTraffic,
      outcomeBreakdown,
      peakHours: peakAnalysis.peakHours,
      heatmap: peakAnalysis.heatmap,
      forecast: peakAnalysis.forecast,
      staffRecommendations,
    };
  }

  async exportBusinessAnalyticsCsv(
    businessId: string,
    options: BusinessBiQueryOptions = {}
  ): Promise<{ filename: string; csv: string }> {
    const dashboard = await this.getBusinessAnalyticsDashboard(businessId, options);
    const safeSlug = dashboard.business.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    const stamp = dashboard.filters.endDate.slice(0, 10);
    return {
      filename: `queueless-analytics-${safeSlug || 'business'}-${stamp}.csv`,
      csv: formatAnalyticsCsv(dashboard),
    };
  }
}

export const analyticsService = new AnalyticsService();
