export const MIN_FORECAST_DAYS = 7;
export const MIN_FORECAST_TICKETS = 50;
export const TARGET_UTILIZATION = 0.8;

export type LoadTier = 'LOW' | 'MODERATE' | 'PEAK' | 'SURGE';

export interface HourlyTrafficPoint {
  hourNum: number;
  hour: string;
  arrivals: number;
  avgArrivalsPerDay: number;
  served: number;
  actualWaitMin: number | null;
  predictedWaitMin: number | null;
  avgServiceMin: number | null;
}

export interface DailyTrafficPoint {
  date: string;
  arrivals: number;
  served: number;
  cancelled: number;
  noShow: number;
  avgWaitMin: number | null;
}

export interface HeatmapCellDto {
  day: string;
  dayIndex: number;
  hourNum: number;
  hourLabel: string;
  avgArrivals: number;
  avgWaitMin: number;
  loadTier: LoadTier;
}

export interface PeakHourSummary {
  hour: string;
  avgArrivalsPerDay: number;
  totalArrivals: number;
  avgWaitMin: number | null;
  loadTier: LoadTier;
}

export interface HourlyForecastItem {
  hour: string;
  expectedArrivalsPerHr: number;
  confidenceNote: string;
}

export interface ForecastReport {
  reliable: boolean;
  status: 'AVAILABLE' | 'INSUFFICIENT_DATA';
  method: 'seasonal_weighted_hourly_average' | null;
  observedDays: number;
  observedTickets: number;
  minRequiredDays: number;
  minRequiredTickets: number;
  message: string;
  hourlyForecast: HourlyForecastItem[];
}

export interface StaffRecommendationItem {
  id: string;
  window: string;
  expectedArrivalsPerHr: number;
  avgServiceDurationSec: number;
  currentStaff: number;
  recommendedStaff: number;
  gap: number;
  currentUtilizationPct: number;
  projectedWaitReductionMin: number;
  loadTier: LoadTier;
  reason: string;
}

export interface BusinessBiSummary {
  totalTickets: number;
  totalServed: number;
  totalWaitingNow: number;
  totalCancelled: number;
  totalNoShow: number;
  totalSkipped: number;
  avgWaitingTimeMin: number | null;
  avgServiceDurationMin: number | null;
  queueUtilizationPct: number;
  cancellationRatePct: number;
  noShowRatePct: number;
  evaluatedPredictionCount: number;
  actualAvgWaitMin: number | null;
  predictedAvgWaitMin: number | null;
  maeMinutes: number | null;
  rmseMinutes: number | null;
  activeStaffCount: number;
}

export interface BusinessAnalyticsDashboardDto {
  business: {
    id: string;
    name: string;
  };
  filters: {
    queueId: string | null;
    queueName: string | null;
    startDate: string;
    endDate: string;
    observedDays: number;
  };
  queues: Array<{
    id: string;
    name: string;
    status: string;
    averageServiceTime: number;
  }>;
  summary: BusinessBiSummary;
  hourlyTraffic: HourlyTrafficPoint[];
  dailyTraffic: DailyTrafficPoint[];
  outcomeBreakdown: Array<{ name: string; value: number; count: number; color: string }>;
  peakHours: PeakHourSummary[];
  heatmap: HeatmapCellDto[];
  forecast: ForecastReport;
  staffRecommendations: StaffRecommendationItem[];
}

const DAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;

export function computeRatePct(numerator: number, denominator: number): number {
  if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator <= 0) {
    return 0;
  }
  return Number(Math.max(0, Math.min(100, (numerator / denominator) * 100)).toFixed(2));
}

/**
 * Utilization = Total Active Service Hours / Available Staff Hours in observed active window.
 */
export function computeUtilizationPct(
  totalServiceSec: number,
  activeStaffCount: number,
  activeHourSlots: number
): number {
  if (totalServiceSec <= 0 || activeStaffCount <= 0 || activeHourSlots <= 0) {
    return 0;
  }
  const availableStaffSec = activeStaffCount * activeHourSlots * 3600;
  const pct = (totalServiceSec / availableStaffSec) * 100;
  return Number(Math.min(250, Math.max(0, pct)).toFixed(1));
}

export function classifyLoadTier(utilizationPct: number): LoadTier {
  if (utilizationPct >= 110) return 'SURGE';
  if (utilizationPct >= 85) return 'PEAK';
  if (utilizationPct >= 55) return 'MODERATE';
  return 'LOW';
}

export interface RawHeatmapBucket {
  mongoDayOfWeek: number; // 1=Sun .. 7=Sat
  hourNum: number;
  count: number;
  avgWaitSec: number | null;
}

export function computePeakHourAnalysis(params: {
  hourlyTraffic: HourlyTrafficPoint[];
  heatmapBuckets: RawHeatmapBucket[];
  observedDays: number;
  observedTickets: number;
  avgServiceDurationSec: number;
  activeStaffCount: number;
  recentWeekHourlyCounts?: Map<number, number>;
}): {
  peakHours: PeakHourSummary[];
  heatmap: HeatmapCellDto[];
  forecast: ForecastReport;
} {
  const {
    hourlyTraffic,
    heatmapBuckets,
    observedDays,
    observedTickets,
    avgServiceDurationSec,
    activeStaffCount,
    recentWeekHourlyCounts,
  } = params;

  const safeDays = Math.max(1, observedDays);
  const serviceSec = Math.max(10, avgServiceDurationSec);
  const staff = Math.max(1, activeStaffCount);

  const ranked = [...hourlyTraffic]
    .filter((h) => h.arrivals > 0)
    .map((h) => {
      const workloadHours = (h.avgArrivalsPerDay * serviceSec) / 3600;
      const utilPct = (workloadHours / staff) * 100;
      return {
        hour: h.hour,
        avgArrivalsPerDay: h.avgArrivalsPerDay,
        totalArrivals: h.arrivals,
        avgWaitMin: h.actualWaitMin,
        loadTier: classifyLoadTier(utilPct),
      } satisfies PeakHourSummary;
    })
    .sort((a, b) => b.avgArrivalsPerDay - a.avgArrivalsPerDay || b.totalArrivals - a.totalArrivals);

  const peakHours = ranked.slice(0, 5);

  // Determine active hour axis from observed traffic (fallback 09:00..18:00 if empty)
  const activeHourSet = new Set<number>(hourlyTraffic.map((h) => h.hourNum));
  if (activeHourSet.size === 0) {
    for (let h = 9; h <= 18; h += 1) activeHourSet.add(h);
  }
  const sortedHours = Array.from(activeHourSet).sort((a, b) => a - b);

  // Map Mongo $dayOfWeek (1=Sun..7=Sat) -> Mon=0..Sun=6
  const bucketMap = new Map<string, { count: number; avgWaitSec: number | null }>();
  for (const b of heatmapBuckets) {
    const monZeroIdx = b.mongoDayOfWeek === 1 ? 6 : b.mongoDayOfWeek - 2;
    bucketMap.set(`${monZeroIdx}-${b.hourNum}`, {
      count: b.count,
      avgWaitSec: b.avgWaitSec,
    });
  }

  // Approximate number of weeks spanned so per-weekday-slot mean is realistic
  const approxWeeks = Math.max(1, safeDays / 7);
  const heatmap: HeatmapCellDto[] = [];

  for (let dayIdx = 0; dayIdx < DAY_LABELS.length; dayIdx += 1) {
    for (const hr of sortedHours) {
      const key = `${dayIdx}-${hr}`;
      const found = bucketMap.get(key);
      const avgArrivals = found ? Number((found.count / approxWeeks).toFixed(1)) : 0;
      const utilPct = ((avgArrivals * serviceSec) / 3600 / staff) * 100;
      heatmap.push({
        day: DAY_LABELS[dayIdx],
        dayIndex: dayIdx,
        hourNum: hr,
        hourLabel: `${String(hr).padStart(2, '0')}:00`,
        avgArrivals,
        avgWaitMin:
          found?.avgWaitSec !== null && found?.avgWaitSec !== undefined
            ? Number((found.avgWaitSec / 60).toFixed(1))
            : 0,
        loadTier: classifyLoadTier(utilPct),
      });
    }
  }

  // Strict data-sufficiency check before claiming a reliable traffic forecast
  if (observedDays < MIN_FORECAST_DAYS || observedTickets < MIN_FORECAST_TICKETS) {
    return {
      peakHours,
      heatmap,
      forecast: {
        reliable: false,
        status: 'INSUFFICIENT_DATA',
        method: null,
        observedDays,
        observedTickets,
        minRequiredDays: MIN_FORECAST_DAYS,
        minRequiredTickets: MIN_FORECAST_TICKETS,
        message: `Forecasting requires at least ${MIN_FORECAST_DAYS} distinct operating days and ${MIN_FORECAST_TICKETS} tickets (currently ${observedDays} days, ${observedTickets} tickets). Showing observed hourly averages only.`,
        hourlyForecast: [],
      },
    };
  }

  // Weighted moving + seasonal hourly forecast (65% full-period hourly avg, 35% recent-7d avg if available)
  const hourlyForecast: HourlyForecastItem[] = hourlyTraffic
    .filter((h) => h.arrivals > 0)
    .map((h) => {
      const fullAvg = h.avgArrivalsPerDay;
      const recentTotal = recentWeekHourlyCounts?.get(h.hourNum);
      const recentAvg =
        recentTotal !== undefined ? Number((recentTotal / 7).toFixed(2)) : fullAvg;
      const blended = Number((0.65 * fullAvg + 0.35 * recentAvg).toFixed(1));
      return {
        hour: h.hour,
        expectedArrivalsPerHr: Math.max(0.1, blended),
        confidenceNote:
          observedTickets >= 200 ? 'Moderate-High Sample Depth' : 'Baseline Sample Depth',
      };
    });

  return {
    peakHours,
    heatmap,
    forecast: {
      reliable: true,
      status: 'AVAILABLE',
      method: 'seasonal_weighted_hourly_average',
      observedDays,
      observedTickets,
      minRequiredDays: MIN_FORECAST_DAYS,
      minRequiredTickets: MIN_FORECAST_TICKETS,
      message: `Weighted hourly traffic forecast derived from ${observedTickets} tickets across ${observedDays} active days.`,
      hourlyForecast,
    },
  };
}

/**
 * Explainable rule-based staffing recommendations derived from expected hourly arrivals,
 * average service duration, current assigned staff count, and an 80% utilization cap.
 */
export function computeStaffRecommendations(params: {
  hourlyTraffic: HourlyTrafficPoint[];
  avgServiceDurationSec: number;
  currentStaffCount: number;
  forecast?: ForecastReport;
}): StaffRecommendationItem[] {
  const { hourlyTraffic, avgServiceDurationSec, currentStaffCount, forecast } = params;
  const serviceSec = Math.max(10, avgServiceDurationSec);
  const currentStaff = Math.max(1, currentStaffCount);

  const forecastMap = new Map<string, number>();
  if (forecast?.reliable) {
    forecast.hourlyForecast.forEach((f) => forecastMap.set(f.hour, f.expectedArrivalsPerHr));
  }

  return hourlyTraffic
    .filter((h) => h.arrivals > 0)
    .map((h) => {
      const expectedArrivalsPerHr = Number(
        (forecastMap.get(h.hour) ?? h.avgArrivalsPerDay).toFixed(1)
      );
      const workloadStaffHours = (expectedArrivalsPerHr * serviceSec) / 3600;
      const currentUtilizationPct = Math.round((workloadStaffHours / currentStaff) * 100);
      const recommendedStaff = Math.max(1, Math.ceil(workloadStaffHours / TARGET_UTILIZATION));
      const gap = Math.max(0, recommendedStaff - currentStaff);
      const loadTier = classifyLoadTier(currentUtilizationPct);

      // Estimate wait relief conservatively from Little's Law capacity expansion when gap > 0
      const observedOrBaseWaitMin =
        h.actualWaitMin ?? Number(((workloadStaffHours * serviceSec) / 60).toFixed(1));
      const projectedWaitReductionMin =
        gap > 0 && observedOrBaseWaitMin > 0
          ? Number(
              Math.max(
                0.5,
                observedOrBaseWaitMin * (1 - currentStaff / recommendedStaff) * 0.75
              ).toFixed(1)
            )
          : 0;

      const avgServiceMin = (serviceSec / 60).toFixed(1);
      const reason =
        gap > 0
          ? `${expectedArrivalsPerHr} arrivals/hr at ${avgServiceMin}m avg service drives ${currentUtilizationPct}% utilization across ${currentStaff} staff (above ${Math.round(
              TARGET_UTILIZATION * 100
            )}% target). Adding +${gap} staff restores utilization below ${Math.round(
              TARGET_UTILIZATION * 100
            )}% and cuts wait by ~${projectedWaitReductionMin}m.`
          : `${expectedArrivalsPerHr} arrivals/hr at ${avgServiceMin}m avg service yields ${currentUtilizationPct}% utilization across ${currentStaff} staff (within <= ${Math.round(
              TARGET_UTILIZATION * 100
            )}% SLA target).`;

      const nextHour = String((h.hourNum + 1) % 24).padStart(2, '0');
      return {
        id: `rec-${h.hourNum}`,
        window: `${h.hour} – ${nextHour}:00`,
        expectedArrivalsPerHr,
        avgServiceDurationSec: Math.round(serviceSec),
        currentStaff,
        recommendedStaff,
        gap,
        currentUtilizationPct,
        projectedWaitReductionMin,
        loadTier,
        reason,
      };
    })
    .sort((a, b) => b.gap - a.gap || b.currentUtilizationPct - a.currentUtilizationPct);
}

function escapeCsvCell(value: unknown): string {
  if (value === null || value === undefined) return '';
  let str = String(value);
  // Prevent CSV spreadsheet formula injection
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function csvRow(cells: unknown[]): string {
  return cells.map(escapeCsvCell).join(',');
}

/**
 * Generates a PII-free multi-section CSV export for BI reporting.
 */
export function formatAnalyticsCsv(dashboard: BusinessAnalyticsDashboardDto): string {
  const lines: string[] = [];

  lines.push(csvRow(['QueueLess 2.0 Business Intelligence Export']));
  lines.push(csvRow(['Business', dashboard.business.name]));
  lines.push(csvRow(['Queue Scope', dashboard.filters.queueName || 'All Queues']));
  lines.push(csvRow(['Start Date', dashboard.filters.startDate]));
  lines.push(csvRow(['End Date', dashboard.filters.endDate]));
  lines.push('');

  lines.push(csvRow(['SUMMARY METRICS', 'VALUE']));
  lines.push(csvRow(['Total Tickets', dashboard.summary.totalTickets]));
  lines.push(csvRow(['Total Customers Served', dashboard.summary.totalServed]));
  lines.push(csvRow(['Total Customers Waiting Now', dashboard.summary.totalWaitingNow]));
  lines.push(csvRow(['Average Waiting Time (min)', dashboard.summary.avgWaitingTimeMin ?? 'N/A']));
  lines.push(
    csvRow(['Average Service Duration (min)', dashboard.summary.avgServiceDurationMin ?? 'N/A'])
  );
  lines.push(csvRow(['Queue Utilization (%)', dashboard.summary.queueUtilizationPct]));
  lines.push(csvRow(['Cancellation Rate (%)', dashboard.summary.cancellationRatePct]));
  lines.push(csvRow(['No-Show Rate (%)', dashboard.summary.noShowRatePct]));
  lines.push(csvRow(['Actual Avg Wait (min)', dashboard.summary.actualAvgWaitMin ?? 'N/A']));
  lines.push(csvRow(['Predicted Avg Wait (min)', dashboard.summary.predictedAvgWaitMin ?? 'N/A']));
  lines.push(csvRow(['Observed MAE (min)', dashboard.summary.maeMinutes ?? 'N/A']));
  lines.push(csvRow(['Forecast Status', dashboard.forecast.status]));
  lines.push('');

  lines.push(
    csvRow([
      'DAILY TRAFFIC',
      'Arrivals',
      'Served',
      'Cancelled',
      'No-Show',
      'Avg Wait (min)',
    ])
  );
  for (const day of dashboard.dailyTraffic) {
    lines.push(
      csvRow([
        day.date,
        day.arrivals,
        day.served,
        day.cancelled,
        day.noShow,
        day.avgWaitMin ?? '',
      ])
    );
  }
  lines.push('');

  lines.push(
    csvRow([
      'HOURLY TRAFFIC',
      'Arrivals',
      'Avg Arrivals/Day',
      'Served',
      'Actual Wait (min)',
      'Predicted Wait (min)',
      'Avg Service (min)',
    ])
  );
  for (const hr of dashboard.hourlyTraffic) {
    lines.push(
      csvRow([
        hr.hour,
        hr.arrivals,
        hr.avgArrivalsPerDay,
        hr.served,
        hr.actualWaitMin ?? '',
        hr.predictedWaitMin ?? '',
        hr.avgServiceMin ?? '',
      ])
    );
  }
  lines.push('');

  lines.push(
    csvRow([
      'STAFF RECOMMENDATIONS',
      'Expected Arrivals/hr',
      'Current Staff',
      'Recommended Staff',
      'Gap',
      'Utilization (%)',
      'Load Tier',
      'Projected Wait Reduction (min)',
      'Reason',
    ])
  );
  for (const rec of dashboard.staffRecommendations) {
    lines.push(
      csvRow([
        rec.window,
        rec.expectedArrivalsPerHr,
        rec.currentStaff,
        rec.recommendedStaff,
        rec.gap,
        rec.currentUtilizationPct,
        rec.loadTier,
        rec.projectedWaitReductionMin,
        rec.reason,
      ])
    );
  }

  return `${lines.join('\r\n')}\r\n`;
}
