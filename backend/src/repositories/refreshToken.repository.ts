import type { ClientSession } from 'mongoose';
import { RefreshToken, type RefreshTokenDocument } from '../models';
import { BaseRepository } from './base.repository';

export class RefreshTokenRepository extends BaseRepository<RefreshTokenDocument> {
  constructor() {
    super(RefreshToken);
  }

  async findByTokenHash(
    tokenHash: string,
    session?: ClientSession
  ): Promise<RefreshTokenDocument | null> {
    return this.findOne({ tokenHash }, session);
  }

  async revokeById(id: string, session?: ClientSession): Promise<RefreshTokenDocument | null> {
    return this.model
      .findByIdAndUpdate(id, { $set: { revokedAt: new Date() } }, { new: true, session })
      .exec();
  }

  async revokeFamily(familyId: string, session?: ClientSession): Promise<void> {
    await this.model
      .updateMany({ familyId, revokedAt: null }, { $set: { revokedAt: new Date() } }, { session })
      .exec();
  }

  async revokeAllForUser(userId: string, session?: ClientSession): Promise<void> {
    await this.model
      .updateMany({ userId, revokedAt: null }, { $set: { revokedAt: new Date() } }, { session })
      .exec();
  }
}
