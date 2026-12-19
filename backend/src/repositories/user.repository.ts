import type { ClientSession } from 'mongoose';
import { User, type UserDocument } from '../models';
import { BaseRepository } from './base.repository';

export class UserRepository extends BaseRepository<UserDocument> {
  constructor() {
    super(User);
  }

  async findByEmail(email: string, session?: ClientSession): Promise<UserDocument | null> {
    return this.model.findOne({ email: email.trim().toLowerCase() }, null, { session }).exec();
  }

  async findByEmailWithPassword(
    email: string,
    session?: ClientSession
  ): Promise<UserDocument | null> {
    return this.model
      .findOne({ email: email.trim().toLowerCase() }, null, { session })
      .select('+password')
      .exec();
  }

  async findByGoogleId(googleId: string, session?: ClientSession): Promise<UserDocument | null> {
    return this.model.findOne({ googleId: googleId.trim() }, null, { session }).exec();
  }
}
