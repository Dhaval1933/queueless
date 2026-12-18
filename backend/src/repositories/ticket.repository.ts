import type { ClientSession, FilterQuery, UpdateQuery } from 'mongoose';
import { ACTIVE_TICKET_STATUSES, type TicketStatus } from '../constants/enums';
import { Ticket, type TicketDocument } from '../models';
import { BaseRepository } from './base.repository';

export class TicketRepository extends BaseRepository<TicketDocument> {
  constructor() {
    super(Ticket);
  }

  async findActiveByQueueAndCustomer(
    queueId: string,
    customerId: string,
    session?: ClientSession
  ): Promise<TicketDocument | null> {
    return this.findOne(
      {
        queueId,
        customerId,
        status: { $in: [...ACTIVE_TICKET_STATUSES] },
      },
      session
    );
  }

  async findByCustomerId(customerId: string): Promise<TicketDocument[]> {
    return this.model
      .find({ customerId })
      .populate({
        path: 'queueId',
        select:
          'name publicCode description status averageServiceTime currentTicketCounter businessId',
        populate: {
          path: 'businessId',
          select: 'name address',
        },
      })
      .sort({ createdAt: -1 })
      .exec();
  }

  async findQueueTickets(queueId: string, status?: TicketStatus): Promise<TicketDocument[]> {
    const filter: FilterQuery<TicketDocument> = { queueId };
    if (status) {
      filter.status = status;
    }
    return this.model
      .find(filter)
      .populate('customerId', 'name email')
      .sort({ ticketNumber: 1 })
      .exec();
  }

  async countWaitingAhead(
    queueId: string,
    ticketNumber: number,
    session?: ClientSession
  ): Promise<number> {
    return this.model
      .countDocuments({
        queueId,
        status: 'WAITING',
        ticketNumber: { $lt: ticketNumber },
      })
      .session(session ?? null)
      .exec();
  }

  async countActiveInProgress(queueId: string, session?: ClientSession): Promise<number> {
    return this.model
      .countDocuments({
        queueId,
        status: { $in: ['CALLED', 'SERVING'] },
      })
      .session(session ?? null)
      .exec();
  }

  async findCurrentlyServing(queueId: string): Promise<TicketDocument | null> {
    return this.model
      .findOne({ queueId, status: 'SERVING' })
      .populate('customerId', 'name email')
      .exec();
  }

  /**
   * Atomically claims the lowest-numbered WAITING ticket in a queue
   * so simultaneous staff Call Next calls cannot double-call the same ticket.
   */
  async claimNextWaitingAtomic(
    queueId: string,
    calledAt: Date = new Date(),
    session?: ClientSession
  ): Promise<TicketDocument | null> {
    return this.model
      .findOneAndUpdate(
        { queueId, status: 'WAITING' },
        { $set: { status: 'CALLED', calledAt } },
        { sort: { ticketNumber: 1 }, new: true, session }
      )
      .exec();
  }

  async transitionStatusAtomic(
    ticketId: string,
    allowedFromStatuses: readonly TicketStatus[],
    update: UpdateQuery<TicketDocument>,
    session?: ClientSession
  ): Promise<TicketDocument | null> {
    return this.model
      .findOneAndUpdate(
        { _id: ticketId, status: { $in: [...allowedFromStatuses] } },
        update,
        { new: true, runValidators: true, session }
      )
      .exec();
  }
}
