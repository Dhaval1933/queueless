import type { ClientSession } from 'mongoose';
import { Business, type BusinessDocument } from '../models';
import { BaseRepository } from './base.repository';

export class BusinessRepository extends BaseRepository<BusinessDocument> {
  constructor() {
    super(Business);
  }

  async findByOwnerId(ownerId: string, session?: ClientSession): Promise<BusinessDocument[]> {
    return this.findMany({ ownerId }, { sort: { createdAt: -1 } }, session);
  }
}
