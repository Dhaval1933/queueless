import { BusinessRepository } from './business.repository';
import { BusinessStaffRepository } from './businessStaff.repository';
import { QueueRepository } from './queue.repository';
import { QueueEventRepository } from './queueEvent.repository';
import { RefreshTokenRepository } from './refreshToken.repository';
import { ServiceHistoryRepository } from './serviceHistory.repository';
import { TicketRepository } from './ticket.repository';
import { UserRepository } from './user.repository';

export const userRepository = new UserRepository();
export const businessRepository = new BusinessRepository();
export const businessStaffRepository = new BusinessStaffRepository();
export const queueRepository = new QueueRepository();
export const ticketRepository = new TicketRepository();
export const queueEventRepository = new QueueEventRepository();
export const serviceHistoryRepository = new ServiceHistoryRepository();
export const refreshTokenRepository = new RefreshTokenRepository();

export { BaseRepository } from './base.repository';
