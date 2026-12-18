import type { QueueStatus } from './domain';

export interface OperatingHour {
  dayOfWeek: number;
  openTime: string;
  closeTime: string;
  isClosed: boolean;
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
  status: QueueStatus;
  averageServiceTime: number;
  currentTicketCounter: number;
  createdAt: string;
  updatedAt: string;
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
