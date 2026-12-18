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

  async findByBusinessPopulated(businessId: string): Promise<BusinessStaffDocument[]> {
    return this.model
      .find({ businessId })
      .populate('userId', 'name email role')
      .populate('assignedQueues', 'name status averageServiceTime')
      .sort({ createdAt: -1 })
      .exec();
  }

  async findByIdAndBusinessPopulated(
    staffId: string,
    businessId: string
  ): Promise<BusinessStaffDocument | null> {
    return this.model
      .findOne({ _id: staffId, businessId })
      .populate('userId', 'name email role')
      .populate('assignedQueues', 'name status averageServiceTime')
      .exec();
  }

  async deleteByIdAndBusiness(
    staffId: string,
    businessId: string
  ): Promise<BusinessStaffDocument | null> {
    return this.model.findOneAndDelete({ _id: staffId, businessId }).exec();
  }

  async isStaffAssignedToQueue(
    userId: string,
    queueId: string,
    session?: ClientSession
  ): Promise<boolean> {
    return this.exists({ userId, assignedQueues: queueId }, session);
  }
}
