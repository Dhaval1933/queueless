import { Schema, model, type Document, type Model, type Types } from 'mongoose';
import { QUEUE_EVENT_TYPES, type QueueEventType } from '../constants/enums';

export interface IQueueEvent {
  queueId: Types.ObjectId;
  ticketId: Types.ObjectId | null;
  eventType: QueueEventType;
  performedBy: Types.ObjectId;
  metadata: Record<string, unknown>;
  createdAt: Date;
}

export interface QueueEventDocument extends IQueueEvent, Document {}

const queueEventSchema = new Schema<QueueEventDocument>(
  {
    queueId: {
      type: Schema.Types.ObjectId,
      ref: 'Queue',
      required: [true, 'queueId is required'],
    },
    ticketId: {
      type: Schema.Types.ObjectId,
      ref: 'Ticket',
      default: null,
    },
    eventType: {
      type: String,
      enum: {
        values: QUEUE_EVENT_TYPES,
        message: 'Invalid queue eventType: {VALUE}',
      },
      required: [true, 'eventType is required'],
    },
    performedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'performedBy is required'],
    },
    metadata: {
      type: Schema.Types.Mixed,
      default: {},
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

queueEventSchema.index({ queueId: 1, createdAt: -1 }, { name: 'idx_queue_event_timeline' });
queueEventSchema.index({ ticketId: 1, createdAt: 1 }, { name: 'idx_ticket_event_timeline' });
queueEventSchema.index({ eventType: 1, createdAt: -1 }, { name: 'idx_event_type_time' });

export const QueueEvent: Model<QueueEventDocument> = model<QueueEventDocument>(
  'QueueEvent',
  queueEventSchema
);
