export type PortalRole = 'public' | 'customer' | 'staff' | 'admin';

export type QueueStatus = 'OPEN' | 'PAUSED' | 'CLOSED';

export type TicketStatus =
  | 'WAITING'
  | 'CALLED'
  | 'SERVING'
  | 'SERVED'
  | 'COMPLETED'
  | 'SKIPPED'
  | 'NO_SHOW'
  | 'CANCELLED';

export type LoadTier = 'LOW' | 'MODERATE' | 'PEAK' | 'SURGE';

export type BusinessCategory = 'Clinic' | 'Banking' | 'Retail' | 'Government' | 'Campus';

export type PredictionSource = 'ML' | 'HEURISTIC';

export interface Business {
  id: string;
  name: string;
  slug: string;
  category: BusinessCategory;
  description: string;
  address: string;
  city: string;
  timezone: string;
  operatingHours: string;
  slaTargetWaitSec: number;
  isActive: boolean;
  activeCounters: number;
  openQueueCount: number;
  shortestWaitSec: number;
}

export interface QueueItem {
  id: string;
  businessId: string;
  businessName: string;
  name: string;
  code: string;
  prefix: string;
  status: QueueStatus;
  qrToken: string;
  maxCapacity: number;
  waitingCount: number;
  activeStaffCount: number;
  avgServiceTimeSec: number;
  estimatedWaitSec: number;
  confidenceLowSec: number;
  confidenceHighSec: number;
  predictionSource: PredictionSource;
  nowServingCode: string | null;
  nowServingCounter: string | null;
  loadTier: LoadTier;
}

export interface TicketStateEntry {
  from: TicketStatus | null;
  to: TicketStatus;
  actor: string;
  at: string;
}

export interface Ticket {
  id: string;
  businessId: string;
  businessName: string;
  queueId: string;
  queueName: string;
  displayCode: string;
  customerName: string;
  customerNote?: string;
  status: TicketStatus;
  priority: 'NORMAL' | 'PRIORITY';
  positionAhead: number;
  estimatedWaitSec: number;
  confidenceLowSec: number;
  confidenceHighSec: number;
  predictionSource: PredictionSource;
  counterLabel: string | null;
  recallCount: number;
  joinedAt: string;
  calledAt?: string;
  servingStartedAt?: string;
  completedAt?: string;
  actualWaitSec?: number;
  actualServiceSec?: number;
  stateHistory: TicketStateEntry[];
}

export interface StaffMember {
  id: string;
  name: string;
  email: string;
  businessId: string;
  businessName: string;
  assignedQueueIds: string[];
  assignedQueueNames: string[];
  counterLabel: string;
  presence: 'ACTIVE' | 'BREAK' | 'OFFLINE';
  servedToday: number;
  avgServiceSec: number;
}

export interface WaitTrendPoint {
  hour: string;
  actualWaitMin: number;
  predictedWaitMin: number;
  arrivals: number;
  completed: number;
}

export interface OutcomeSlice {
  name: string;
  value: number;
  color: string;
}

export interface PeakHeatmapCell {
  day: string;
  hourLabel: string;
  avgArrivals: number;
  avgWaitMin: number;
  loadTier: LoadTier;
}

export interface StaffRecommendation {
  id: string;
  window: string;
  predictedArrivalsPerHr: number;
  currentStaff: number;
  recommendedStaff: number;
  gap: number;
  projectedWaitReductionMin: number;
  loadTier: LoadTier;
}

export interface AppNotification {
  id: string;
  title: string;
  message: string;
  timeAgo: string;
  tone: 'info' | 'success' | 'warning';
  unread: boolean;
}
