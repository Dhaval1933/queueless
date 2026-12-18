import type { ClientSession } from 'mongoose';
import { queueRepository } from '../repositories';
import { BaseService } from './base.service';

export class TicketNumberService extends BaseService {
  /**
   * Allocates the next strictly increasing ticket number for a queue atomically.
   */
  async allocateNextTicketNumber(queueId: string, session?: ClientSession): Promise<number> {
    const updatedQueue = await queueRepository.incrementTicketCounterAtomic(queueId, session);
    const queue = this.assertFound(updatedQueue, 'Queue');
    return queue.currentTicketCounter;
  }
}

export const ticketNumberService = new TicketNumberService();
