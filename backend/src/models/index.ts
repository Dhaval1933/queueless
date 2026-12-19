import { User, type AuthProvider, type IUser, type UserDocument } from './user.model';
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
import { Queue, generateQueuePublicCode, type IQueue, type QueueDocument } from './queue.model';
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
  generateQueuePublicCode,
  Ticket,
  QueueEvent,
  ServiceHistory,
  RefreshToken,
  type AuthProvider,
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
  const queuesMissingCode = await Queue.find({
    $or: [{ publicCode: { $exists: false } }, { publicCode: null }, { publicCode: '' }],
  })
    .select('_id')
    .exec();

  if (queuesMissingCode.length > 0) {
    await Promise.all(
      queuesMissingCode.map((q) =>
        Queue.updateOne({ _id: q._id }, { $set: { publicCode: generateQueuePublicCode() } }).exec()
      )
    );
  }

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
