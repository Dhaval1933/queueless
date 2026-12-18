import type { ClientSession } from 'mongoose';
import { BusinessStaff, type BusinessStaffDocument } from '../models';
import { BaseRepository } from './base.repository';

export class BusinessStaffRepository extends BaseRepository<BusinessStaffDocument> {
  constructor() {
    super(BusinessStaff);
  }

  async findByBusinessAndUser(
    businessId: string,
    userId: string,
    session?: ClientSession
  ): Promise<BusinessStaffDocument | null> {
    return this.findOne({ businessId, userId }, session);
  }

  async findByUserId(userId: string, session?: ClientSession): Promise<BusinessStaffDocument[]> {
    return this.findMany({ userId }, {}, session);
  }

  async isStaffAssignedToQueue(
    userId: string,
    queueId: string,
    session?: ClientSession
  ): Promise<boolean> {
    return this.exists({ userId, assignedQueues: queueId }, session);
  }
}
