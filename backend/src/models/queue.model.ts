import crypto from 'node:crypto';
import { Schema, model, type Document, type Model, type Types } from 'mongoose';
import { QUEUE_STATUSES, type QueueStatus } from '../constants/enums';

export const generateQueuePublicCode = (): string => {
  return `ql_${crypto.randomBytes(6).toString('base64url')}`;
};

export interface IQueue {
  businessId: Types.ObjectId;
  name: string;
  description: string;
  publicCode: string;
  status: QueueStatus;
  averageServiceTime: number;
  currentTicketCounter: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface QueueDocument extends IQueue, Document {}

const queueSchema = new Schema<QueueDocument>(
  {
    businessId: {
      type: Schema.Types.ObjectId,
      ref: 'Business',
      required: [true, 'businessId is required'],
    },
    name: {
      type: String,
      required: [true, 'Queue name is required'],
      trim: true,
      minlength: [2, 'Queue name must be at least 2 characters'],
      maxlength: [120, 'Queue name cannot exceed 120 characters'],
    },
    description: {
      type: String,
      trim: true,
      maxlength: [500, 'Description cannot exceed 500 characters'],
      default: '',
    },
    publicCode: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      default: generateQueuePublicCode,
    },
    status: {
      type: String,
      enum: {
        values: QUEUE_STATUSES,
        message: 'Invalid queue status: {VALUE}',
      },
      default: 'OPEN',
      required: true,
    },
    averageServiceTime: {
      type: Number,
      required: true,
      default: 300,
      min: [10, 'averageServiceTime must be at least 10 seconds'],
      max: [14400, 'averageServiceTime cannot exceed 14400 seconds'],
    },
    currentTicketCounter: {
      type: Number,
      required: true,
      default: 0,
      min: [0, 'currentTicketCounter cannot be negative'],
      validate: {
        validator: Number.isInteger,
        message: 'currentTicketCounter must be an integer',
      },
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform: (_doc, ret: Record<string, unknown>) => {
        delete ret.__v;
        return ret;
      },
    },
  }
);

queueSchema.index({ businessId: 1, name: 1 }, { unique: true, name: 'uniq_business_queue_name' });
queueSchema.index({ businessId: 1, status: 1 }, { name: 'idx_queue_business_status' });
queueSchema.index({ status: 1, createdAt: -1 }, { name: 'idx_queue_active_status' });
queueSchema.index({ publicCode: 1 }, { unique: true, name: 'uniq_queue_public_code' });

export const Queue: Model<QueueDocument> = model<QueueDocument>('Queue', queueSchema);
