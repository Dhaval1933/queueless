import type { Socket } from 'socket.io';
import type { QueueStatus, TicketStatus, UserRole } from '../constants/enums';
import type { EstimationSource } from '../services/waitTime.service';

export interface SocketUser {
  id: string;
  email: string;
  role: UserRole;
}

export interface SocketData {
  user: SocketUser;
}

export type TypedSocket = Socket<
  ClientToServerEvents,
  ServerToClientEvents,
  Record<string, never>,
  SocketData
>;

export type QueueChannel = 'customer' | 'staff';

export type TicketRealtimeEvent =
  | 'ticket_created'
  | 'ticket_called'
  | 'ticket_serving'
  | 'ticket_served'
  | 'ticket_skipped'
  | 'ticket_cancelled';

export interface SanitizedQueueUpdatePayload {
  queueId: string;
  businessId: string;
  publicCode: string;
  name: string;
  status: QueueStatus;
  waitingCount: number;
  nowServingTicketNumber: number | null;
  effectiveServiceTimeSec: number;
  estimatedWaitSeconds: number;
  estimationSource: EstimationSource;
  serverTimestamp: string;
}

/**
 * Strictly PII-free ticket event payload for public/customer rooms (`queue:<id>:customer`).
 * Never exposes customerName, customerEmail, or customerId.
 */
export interface SanitizedTicketEventPayload {
  id: string;
  queueId: string;
  queuePublicCode: string;
  ticketNumber: number;
  status: TicketStatus;
  nowServingTicketNumber: number | null;
  serverTimestamp: string;
}

/**
 * Personal ticket update payload emitted only to `user:<customerId>`.
 */
export interface PersonalTicketEventPayload extends SanitizedTicketEventPayload {
  queuePosition: number | null;
  peopleAhead: number | null;
  estimatedWaitSeconds: number;
}

/**
 * Operational payload emitted only to authorized `queue:<id>:staff` and `business:<id>` rooms.
 */
export interface StaffTicketEventPayload extends SanitizedTicketEventPayload {
  customerName?: string;
  calledAt: string | null;
  servingStartedAt: string | null;
  servedAt: string | null;
  queuePosition: number | null;
  peopleAhead: number | null;
  estimatedWaitSeconds: number;
}

export interface ConnectionStatusPayload {
  status: 'connected' | 'subscribed' | 'unsubscribed' | 'reconnected';
  socketId: string;
  userId: string;
  role: UserRole;
  room?: string;
  channel?: QueueChannel;
  serverTimestamp: string;
}

export interface JoinQueueRoomPayload {
  queueId?: string;
}

export interface JoinQueueRoomAck {
  ok: boolean;
  room?: string;
  channel?: QueueChannel;
  alreadyJoined?: boolean;
  code?: string;
  message?: string;
}

export interface LeaveQueueRoomPayload {
  queueId?: string;
}

export interface SimpleAck {
  ok: boolean;
  code?: string;
  message?: string;
}

export interface RequestQueueSyncPayload {
  queueId?: string;
}

export interface QueueSyncAck {
  ok: boolean;
  channel?: QueueChannel;
  queue?: SanitizedQueueUpdatePayload;
  myTicket?: unknown;
  tickets?: unknown[];
  nowServing?: unknown;
  serverTimestamp?: string;
  code?: string;
  message?: string;
}

export interface PingRequestPayload {
  clientSentAt?: number;
}

export interface PingAckPayload {
  ok: true;
  clientSentAt: number;
  serverReceivedAt: number;
  serverTimestamp: string;
}

export interface ClientToServerEvents {
  join_queue_room: (
    payload: JoinQueueRoomPayload,
    ack?: (response: JoinQueueRoomAck) => void
  ) => void;
  leave_queue_room: (
    payload: LeaveQueueRoomPayload,
    ack?: (response: SimpleAck) => void
  ) => void;
  request_queue_sync: (
    payload: RequestQueueSyncPayload,
    ack?: (response: QueueSyncAck) => void
  ) => void;
  ping: (payload: PingRequestPayload, ack?: (response: PingAckPayload) => void) => void;
}

export interface ServerToClientEvents {
  queue_updated: (payload: SanitizedQueueUpdatePayload) => void;
  ticket_created: (
    payload: SanitizedTicketEventPayload | PersonalTicketEventPayload | StaffTicketEventPayload
  ) => void;
  ticket_called: (
    payload: SanitizedTicketEventPayload | PersonalTicketEventPayload | StaffTicketEventPayload
  ) => void;
  ticket_serving: (
    payload: SanitizedTicketEventPayload | PersonalTicketEventPayload | StaffTicketEventPayload
  ) => void;
  ticket_served: (
    payload: SanitizedTicketEventPayload | PersonalTicketEventPayload | StaffTicketEventPayload
  ) => void;
  ticket_skipped: (
    payload: SanitizedTicketEventPayload | PersonalTicketEventPayload | StaffTicketEventPayload
  ) => void;
  ticket_cancelled: (
    payload: SanitizedTicketEventPayload | PersonalTicketEventPayload | StaffTicketEventPayload
  ) => void;
  connection_status: (payload: ConnectionStatusPayload) => void;
}
