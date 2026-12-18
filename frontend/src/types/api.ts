import type { QueueStatus, TicketStatus } from './domain';

export interface OperatingHour {
  dayOfWeek: number;
  openTime: string;
  closeTime: string;
  isClosed: boolean;
}

export type EstimationSource = 'ROLLING_AVERAGE' | 'FALLBACK_DEFAULT';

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
  estimationSource: EstimationSource;
  effectiveServiceTimeSec: number;
  nowServingTicketNumber: number | null;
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
  tickets: ApiTicketDetail[];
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
