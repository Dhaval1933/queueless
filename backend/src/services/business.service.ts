import mongoose, { type FilterQuery, type Types } from 'mongoose';
import type { UserRole } from '../constants/enums';
import { AppError } from '../middleware/errorHandler';
import { Business, Queue, type BusinessDocument, type OperatingHour } from '../models';
import {
  businessRepository,
  businessStaffRepository,
  queueRepository,
  userRepository,
} from '../repositories';
import type {
  AddStaffInput,
  CreateBusinessInput,
  UpdateBusinessInput,
} from '../validations/business.validation';
import { BaseService } from './base.service';

export interface EnrichedBusiness {
  id: string;
  name: string;
  description: string;
  address: string;
  ownerId: string;
  operatingHours: OperatingHour[];
  queueCount: number;
  activeQueueCount: number;
  createdAt: Date;
  updatedAt: Date;
}

const escapeRegex = (input: string): string => input.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const mapBusinessSummary = (
  doc: BusinessDocument,
  counts: { queueCount: number; activeQueueCount: number }
): EnrichedBusiness => ({
  id: String(doc._id),
  name: doc.name,
  description: doc.description,
  address: doc.address,
  ownerId: String(doc.ownerId),
  operatingHours: doc.operatingHours,
  queueCount: counts.queueCount,
  activeQueueCount: counts.activeQueueCount,
  createdAt: doc.createdAt,
  updatedAt: doc.updatedAt,
});

export class BusinessService extends BaseService {
  private async enrichBusinesses(businesses: BusinessDocument[]): Promise<EnrichedBusiness[]> {
    if (businesses.length === 0) return [];

    const businessIds = businesses.map((b) => b._id as Types.ObjectId);
    const aggregated = await Queue.aggregate<{
      _id: Types.ObjectId;
      queueCount: number;
      activeQueueCount: number;
    }>([
      { $match: { businessId: { $in: businessIds } } },
      {
        $group: {
          _id: '$businessId',
          queueCount: { $sum: 1 },
          activeQueueCount: {
            $sum: { $cond: [{ $eq: ['$status', 'OPEN'] }, 1, 0] },
          },
        },
      },
    ]);

    const countMap = new Map<string, { queueCount: number; activeQueueCount: number }>();
    for (const row of aggregated) {
      countMap.set(String(row._id), {
        queueCount: row.queueCount,
        activeQueueCount: row.activeQueueCount,
      });
    }

    return businesses.map((b) =>
      mapBusinessSummary(b, countMap.get(String(b._id)) ?? { queueCount: 0, activeQueueCount: 0 })
    );
  }

  async listPublicBusinesses(search?: string): Promise<EnrichedBusiness[]> {
    const filter: FilterQuery<BusinessDocument> = {};
    if (search && search.trim()) {
      const pattern = new RegExp(escapeRegex(search.trim()), 'i');
      filter.$or = [{ name: pattern }, { description: pattern }, { address: pattern }];
    }
    const businesses = await businessRepository.findMany(filter, { sort: { createdAt: -1 } });
    return this.enrichBusinesses(businesses);
  }

  async listUserBusinesses(userId: string, role: UserRole): Promise<EnrichedBusiness[]> {
    if (role === 'ADMIN') {
      const owned = await businessRepository.findByOwnerId(userId);
      return this.enrichBusinesses(owned);
    }

    if (role === 'STAFF') {
      const memberships = await businessStaffRepository.findByUserId(userId);
      const businessIds = memberships.map((m) => m.businessId);
      if (businessIds.length === 0) return [];
      const businesses = await businessRepository.findMany(
        { _id: { $in: businessIds } },
        { sort: { createdAt: -1 } }
      );
      return this.enrichBusinesses(businesses);
    }

    return [];
  }

  async getBusinessDetails(businessId: string) {
    const businessDoc = this.assertFound(
      await businessRepository.findById(businessId),
      'Business'
    );
    const queues = await queueRepository.findByBusinessId(businessId);
    const activeQueueCount = queues.filter((q) => q.status === 'OPEN').length;

    return {
      business: mapBusinessSummary(businessDoc, {
        queueCount: queues.length,
        activeQueueCount,
      }),
      queues,
    };
  }

  async createBusiness(ownerId: string, input: CreateBusinessInput): Promise<EnrichedBusiness> {
    const created = await businessRepository.create({
      name: input.name,
      description: input.description ?? '',
      address: input.address,
      ownerId: new mongoose.Types.ObjectId(ownerId),
      operatingHours: input.operatingHours ?? [],
    });
    return mapBusinessSummary(created, { queueCount: 0, activeQueueCount: 0 });
  }

  async updateBusiness(businessId: string, input: UpdateBusinessInput): Promise<EnrichedBusiness> {
    const updated = this.assertFound(
      await businessRepository.updateById(businessId, { $set: input }),
      'Business'
    );
    const [enriched] = await this.enrichBusinesses([updated]);
    return enriched;
  }

  async updateOperatingHours(
    businessId: string,
    operatingHours: OperatingHour[]
  ): Promise<EnrichedBusiness> {
    const updated = this.assertFound(
      await businessRepository.updateById(businessId, { $set: { operatingHours } }),
      'Business'
    );
    const [enriched] = await this.enrichBusinesses([updated]);
    return enriched;
  }

  async listBusinessStaff(businessId: string) {
    this.assertFound(await businessRepository.findById(businessId), 'Business');
    return businessStaffRepository.findByBusinessPopulated(businessId);
  }

  private async validateBusinessQueueIds(
    businessId: string,
    queueIds: string[]
  ): Promise<mongoose.Types.ObjectId[]> {
    const uniqueIds = Array.from(new Set(queueIds));
    if (uniqueIds.length === 0) return [];

    const queues = await queueRepository.findMany({
      _id: { $in: uniqueIds },
      businessId,
    });
    if (queues.length !== uniqueIds.length) {
      throw new AppError(
        'One or more assigned queues do not belong to this business',
        400,
        'INVALID_QUEUE_ASSIGNMENT'
      );
    }

    return uniqueIds.map((id) => new mongoose.Types.ObjectId(id));
  }

  async addStaffMember(businessId: string, input: AddStaffInput) {
    this.assertFound(await businessRepository.findById(businessId), 'Business');

    const staffUser = await userRepository.findByEmail(input.email);
    if (!staffUser) {
      throw new AppError(
        `No registered user found with email "${input.email}"`,
        404,
        'USER_NOT_FOUND'
      );
    }

    if (staffUser.role !== 'STAFF') {
      throw new AppError(
        `User "${input.email}" must have role STAFF (found ${staffUser.role})`,
        400,
        'INVALID_STAFF_ROLE'
      );
    }

    const existingAssignment = await businessStaffRepository.findByBusinessAndUser(
      businessId,
      String(staffUser._id)
    );
    if (existingAssignment) {
      throw new AppError(
        'This staff member is already assigned to the business',
        409,
        'STAFF_ALREADY_ASSIGNED'
      );
    }

    const validQueueObjectIds = await this.validateBusinessQueueIds(
      businessId,
      input.assignedQueues
    );

    const created = await businessStaffRepository.create({
      businessId: new mongoose.Types.ObjectId(businessId),
      userId: staffUser._id as Types.ObjectId,
      assignedQueues: validQueueObjectIds,
    });

    return this.assertFound(
      await businessStaffRepository.findByIdAndBusinessPopulated(String(created._id), businessId),
      'BusinessStaff'
    );
  }

  async assignStaffQueues(businessId: string, staffId: string, assignedQueues: string[]) {
    const existing = await businessStaffRepository.findOne({
      _id: staffId,
      businessId,
    });
    this.assertFound(existing, 'BusinessStaff');

    const validQueueObjectIds = await this.validateBusinessQueueIds(businessId, assignedQueues);

    await businessStaffRepository.updateById(staffId, {
      $set: { assignedQueues: validQueueObjectIds },
    });

    return this.assertFound(
      await businessStaffRepository.findByIdAndBusinessPopulated(staffId, businessId),
      'BusinessStaff'
    );
  }

  async removeStaffMember(businessId: string, staffId: string): Promise<void> {
    const removed = await businessStaffRepository.deleteByIdAndBusiness(staffId, businessId);
    this.assertFound(removed, 'BusinessStaff');
  }
}

export const businessService = new BusinessService();
