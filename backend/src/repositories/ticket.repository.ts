import type { ClientSession, UpdateQuery } from 'mongoose';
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
