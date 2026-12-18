import { User, type IUser, type UserDocument } from './user.model';
import {
  Business,
  type IBusiness,
  type BusinessDocument,
  type OperatingHour,
} from './business.model';
import {
  BusinessStaff,
  type IBusinessStaff,
  type BusinessStaffDocument,
} from './businessStaff.model';
import { Queue, type IQueue, type QueueDocument } from './queue.model';
import { Ticket, type ITicket, type TicketDocument } from './ticket.model';
import { QueueEvent, type IQueueEvent, type QueueEventDocument } from './queueEvent.model';
import {
  ServiceHistory,
  type IServiceHistory,
  type ServiceHistoryDocument,
} from './serviceHistory.model';
import {
  RefreshToken,
  type IRefreshToken,
  type RefreshTokenDocument,
} from './refreshToken.model';

export {
  User,
  Business,
  BusinessStaff,
  Queue,
  Ticket,
  QueueEvent,
  ServiceHistory,
  RefreshToken,
  type IUser,
  type UserDocument,
  type IBusiness,
  type BusinessDocument,
  type OperatingHour,
  type IBusinessStaff,
  type BusinessStaffDocument,
  type IQueue,
  type QueueDocument,
  type ITicket,
  type TicketDocument,
  type IQueueEvent,
  type QueueEventDocument,
  type IServiceHistory,
  type ServiceHistoryDocument,
  type IRefreshToken,
  type RefreshTokenDocument,
};

export const syncAllModelIndexes = async (): Promise<void> => {
  await Promise.all([
    User.syncIndexes(),
    Business.syncIndexes(),
    BusinessStaff.syncIndexes(),
    Queue.syncIndexes(),
    Ticket.syncIndexes(),
    QueueEvent.syncIndexes(),
    ServiceHistory.syncIndexes(),
    RefreshToken.syncIndexes(),
  ]);
};
