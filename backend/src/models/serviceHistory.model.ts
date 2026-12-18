import { Schema, model, type Document, type Model, type Types } from 'mongoose';

export interface IServiceHistory {
  queueId: Types.ObjectId;
  ticketId: Types.ObjectId;
  waitingDuration: number;
  serviceDuration: number;
  createdAt: Date;
}

export interface ServiceHistoryDocument extends IServiceHistory, Document {}

const serviceHistorySchema = new Schema<ServiceHistoryDocument>(
  {
    queueId: {
      type: Schema.Types.ObjectId,
      ref: 'Queue',
      required: [true, 'queueId is required'],
    },
    ticketId: {
      type: Schema.Types.ObjectId,
      ref: 'Ticket',
      required: [true, 'ticketId is required'],
      unique: true,
    },
    waitingDuration: {
      type: Number,
      required: [true, 'waitingDuration is required'],
      min: [0, 'waitingDuration cannot be negative'],
    },
    serviceDuration: {
      type: Number,
      required: [true, 'serviceDuration is required'],
      min: [0, 'serviceDuration cannot be negative'],
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    toJSON: {
      transform: (_doc, ret: Record<string, unknown>) => {
        delete ret.__v;
        return ret;
      },
    },
  }
);

serviceHistorySchema.index({ queueId: 1, createdAt: -1 }, { name: 'idx_history_queue_recent' });

export const ServiceHistory: Model<ServiceHistoryDocument> = model<ServiceHistoryDocument>(
  'ServiceHistory',
  serviceHistorySchema
);
