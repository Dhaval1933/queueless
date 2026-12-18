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

export {
  User,
  Business,
  BusinessStaff,
  Queue,
  Ticket,
  QueueEvent,
  ServiceHistory,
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
  ]);
};
