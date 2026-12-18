import type {
  ClientSession,
  Document,
  FilterQuery,
  Model,
  QueryOptions,
  UpdateQuery,
} from 'mongoose';

export class BaseRepository<TDoc extends Document> {
  constructor(protected readonly model: Model<TDoc>) {}

  async findById(id: string, session?: ClientSession): Promise<TDoc | null> {
    return this.model.findById(id, null, { session }).exec();
  }

  async findOne(
    filter: FilterQuery<TDoc>,
    session?: ClientSession
  ): Promise<TDoc | null> {
    return this.model.findOne(filter, null, { session }).exec();
  }

  async findMany(
    filter: FilterQuery<TDoc> = {},
    options: QueryOptions<TDoc> = {},
    session?: ClientSession
  ): Promise<TDoc[]> {
    return this.model.find(filter, null, { ...options, session }).exec();
  }

  async create(payload: Partial<TDoc>, session?: ClientSession): Promise<TDoc> {
    const [created] = await this.model.create([payload], { session });
    return created;
  }

  async updateById(
    id: string,
    update: UpdateQuery<TDoc>,
    session?: ClientSession
  ): Promise<TDoc | null> {
    return this.model.findByIdAndUpdate(id, update, { new: true, runValidators: true, session }).exec();
  }

  async deleteById(id: string, session?: ClientSession): Promise<TDoc | null> {
    return this.model.findByIdAndDelete(id, { session }).exec();
  }

  async count(filter: FilterQuery<TDoc> = {}, session?: ClientSession): Promise<number> {
    return this.model.countDocuments(filter).session(session ?? null).exec();
  }

  async exists(filter: FilterQuery<TDoc>, session?: ClientSession): Promise<boolean> {
    const doc = await this.model.exists(filter).session(session ?? null);
    return Boolean(doc);
  }
}
