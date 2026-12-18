import type { QueueStatus, TicketStatus } from './domain';

export type SocketConnectionState =
  | 'connected'
  | 'connecting'
  | 'reconnecting'
  | 'disconnected'
  | 'offline';

export type NetworkQuality = 'GOOD' | 'DEGRADED' | 'OFFLINE';

export type TransportKind = 'websocket' | 'polling' | 'none';

export interface RealtimeQueueUpdatePayload {
  queueId: string;
  businessId: string;
  publicCode: string;
  name: string;
  status: QueueStatus;
  waitingCount: number;
  nowServingTicketNumber: number | null;
  effectiveServiceTimeSec: number;
  estimatedWaitSeconds: number;
  estimationSource: 'ROLLING_AVERAGE' | 'FALLBACK_DEFAULT';
  serverTimestamp: string;
}

export interface RealtimeTicketPayload {
  id: string;
  queueId: string;
  queuePublicCode: string;
  ticketNumber: number;
  status: TicketStatus;
  nowServingTicketNumber: number | null;
  serverTimestamp: string;
  customerName?: string;
  queuePosition?: number | null;
  peopleAhead?: number | null;
  estimatedWaitSeconds?: number;
}

export interface ConnectionStatusEventPayload {
  status: 'connected' | 'subscribed' | 'unsubscribed' | 'reconnected';
  socketId: string;
  userId: string;
  role: string;
  room?: string;
  channel?: 'customer' | 'staff';
  serverTimestamp: string;
}

export interface NetworkDiagnosticsState {
  connectionState: SocketConnectionState;
  transport: TransportKind;
  latencyMs: number | null;
  avgLatencyMs: number | null;
  reconnectAttempts: number;
  lastConnectedAt: string | null;
  lastPingAt: string | null;
  lastSyncAt: string | null;
  quality: NetworkQuality;
  resyncGeneration: number;
  activeQueueRoomCount: number;
}

export const REALTIME_QUEUE_EVENTS = [
  'queue_updated',
  'ticket_created',
  'ticket_called',
  'ticket_serving',
  'ticket_served',
  'ticket_skipped',
  'ticket_cancelled',
] as const;

export type RealtimeQueueEventName = (typeof REALTIME_QUEUE_EVENTS)[number];
