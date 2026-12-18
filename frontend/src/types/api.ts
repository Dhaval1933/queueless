import type { QueueStatus, TicketStatus } from './domain';

export interface OperatingHour {
  dayOfWeek: number;
  openTime: string;
  closeTime: string;
  isClosed: boolean;
}

export type EstimationSource = 'ML_MODEL' | 'ROLLING_AVERAGE' | 'FALLBACK_DEFAULT';

export interface ApiTicketDetail {
  id: string;
  queueId: string;
  queuePublicCode: string;
  queueName: string;
  queueStatus: QueueStatus;
  businessId: string;
  businessName: string;
  businessAddress: string;
  customerId: string;
  customerName?: string;
  customerEmail?: string;
  ticketNumber: number;
  status: TicketStatus;
  joinedAt: string;
  calledAt: string | null;
  servingStartedAt: string | null;
  servedAt: string | null;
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

export interface ApiQueueWaitEstimate {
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
  fallbackReason: string | null;
  disclaimer: string;
}

export interface ApiCustomerTicketsResponse {
  activeTickets: ApiTicketDetail[];
  historyTickets: ApiTicketDetail[];
}

export interface ApiQueueTicketsResponse {
  queue: ApiQueue;
  nowServing: ApiTicketDetail | null;
  effectiveServiceTimeSec: number;
  estimationSource: EstimationSource;
  queueWaitEstimate: ApiQueueWaitEstimate | null;
  tickets: ApiTicketDetail[];
}

export interface ApiMlServiceStatus {
  available: boolean;
  modelLoaded: boolean;
  modelVersion: string | null;
  selectedModel: string | null;
  datasetSource: string | null;
  testMaeMinutes: number | null;
  testRmseMinutes: number | null;
  disclaimer: string | null;
  reason?: string;
}

export interface ApiQueueWaitAnalytics {
  queue: {
    id: string;
    name: string;
    status: QueueStatus;
    averageServiceTime: number;
  };
  days: number;
  liveEstimate: ApiQueueWaitEstimate | null;
  summary: {
    totalServedRecords: number;
    evaluatedPredictionCount: number;
    actualAvgWaitMin: number | null;
    predictedAvgWaitMin: number | null;
    maeMinutes: number | null;
    rmseMinutes: number | null;
    hasOperationalData: boolean;
  };
  hourlyTrends: Array<{
    hour: string;
    actualWaitMin: number;
    predictedWaitMin: number | null;
    sampleCount: number;
  }>;
  outcomeBreakdown: Array<{
    name: string;
    value: number;
    color: string;
  }>;
  recentRecords: Array<{
    id: string;
    recordedAt: string;
    actualWaitMin: number;
    predictedWaitMin: number | null;
    serviceDurationMin: number;
    predictionSource: string | null;
    predictionModelVersion: string | null;
  }>;
}

export interface ApiHourlyTrafficPoint {
  hourNum: number;
  hour: string;
  arrivals: number;
  avgArrivalsPerDay: number;
  served: number;
  actualWaitMin: number | null;
  predictedWaitMin: number | null;
  avgServiceMin: number | null;
}

export interface ApiDailyTrafficPoint {
  date: string;
  arrivals: number;
  served: number;
  cancelled: number;
  noShow: number;
  avgWaitMin: number | null;
}

export interface ApiStaffRecommendationItem {
  id: string;
  window: string;
  expectedArrivalsPerHr: number;
  avgServiceDurationSec: number;
  currentStaff: number;
  recommendedStaff: number;
  gap: number;
  currentUtilizationPct: number;
  projectedWaitReductionMin: number;
  loadTier: 'LOW' | 'MODERATE' | 'PEAK' | 'SURGE';
  reason: string;
}

export interface ApiBusinessAnalyticsDashboard {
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
    status: QueueStatus;
    averageServiceTime: number;
  }>;
  summary: {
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
  };
  hourlyTraffic: ApiHourlyTrafficPoint[];
  dailyTraffic: ApiDailyTrafficPoint[];
  outcomeBreakdown: Array<{ name: string; value: number; count: number; color: string }>;
  peakHours: Array<{
    hour: string;
    avgArrivalsPerDay: number;
    totalArrivals: number;
    avgWaitMin: number | null;
    loadTier: 'LOW' | 'MODERATE' | 'PEAK' | 'SURGE';
  }>;
  heatmap: Array<{
    day: string;
    dayIndex: number;
    hourNum: number;
    hourLabel: string;
    avgArrivals: number;
    avgWaitMin: number;
    loadTier: 'LOW' | 'MODERATE' | 'PEAK' | 'SURGE';
  }>;
  forecast: {
    reliable: boolean;
    status: 'AVAILABLE' | 'INSUFFICIENT_DATA';
    method: string | null;
    observedDays: number;
    observedTickets: number;
    minRequiredDays: number;
    minRequiredTickets: number;
    message: string;
    hourlyForecast: Array<{
      hour: string;
      expectedArrivalsPerHr: number;
      confidenceNote: string;
    }>;
  };
  staffRecommendations: ApiStaffRecommendationItem[];
}

export interface ApiBusiness {
  id: string;
  name: string;
  description: string;
  address: string;
  ownerId: string;
  operatingHours: OperatingHour[];
  queueCount: number;
  activeQueueCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface ApiQueue {
  _id: string;
  businessId:
    | string
    | {
        _id: string;
        name: string;
        address: string;
        operatingHours?: OperatingHour[];
      };
  name: string;
  description: string;
  publicCode: string;
  status: QueueStatus;
  averageServiceTime: number;
  currentTicketCounter: number;
  createdAt: string;
  updatedAt: string;
}

export interface ApiPublicQueueInfo {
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

export interface ApiQueueQrResponse {
  publicCode: string;
  queueName: string;
  businessName: string;
  status: QueueStatus;
  joinUrl: string;
  qrSvg: string;
  qrPngDataUrl: string;
}

export interface ApiBusinessStaff {
  _id: string;
  businessId: string;
  userId: {
    _id: string;
    name: string;
    email: string;
    role: string;
  };
  assignedQueues: Array<{
    _id: string;
    name: string;
    status: QueueStatus;
    averageServiceTime: number;
  }>;
  createdAt: string;
  updatedAt: string;
}

export interface CreateBusinessPayload {
  name: string;
  description?: string;
  address: string;
  operatingHours?: OperatingHour[];
}

export type UpdateBusinessPayload = Partial<CreateBusinessPayload>;

export interface CreateQueuePayload {
  name: string;
  description?: string;
  averageServiceTime: number;
  status?: QueueStatus;
}

export interface UpdateQueuePayload {
  name?: string;
  description?: string;
  averageServiceTime?: number;
}
