import { Schema, model, type Document, type Model, type Types } from 'mongoose';
import {
  ACTIVE_TICKET_STATUSES,
  TICKET_STATUSES,
  type TicketStatus,
} from '../constants/enums';

export interface ITicket {
  queueId: Types.ObjectId;
  customerId: Types.ObjectId;
  ticketNumber: number;
  status: TicketStatus;
  joinedAt: Date;
  calledAt: Date | null;
  servingStartedAt: Date | null;
  servedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface TicketDocument extends ITicket, Document {}

const ticketSchema = new Schema<TicketDocument>(
  {
    queueId: {
      type: Schema.Types.ObjectId,
      ref: 'Queue',
      required: [true, 'queueId is required'],
    },
    customerId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'customerId is required'],
    },
    ticketNumber: {
      type: Number,
      required: [true, 'ticketNumber is required'],
      min: [1, 'ticketNumber must be at least 1'],
      validate: {
        validator: Number.isInteger,
        message: 'ticketNumber must be an integer',
      },
    },
    status: {
      type: String,
      enum: {
        values: TICKET_STATUSES,
        message: 'Invalid ticket status: {VALUE}',
      },
      required: true,
      default: 'WAITING',
    },
    joinedAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
    calledAt: {
      type: Date,
      default: null,
    },
    servingStartedAt: {
      type: Date,
      default: null,
    },
    servedAt: {
      type: Date,
      default: null,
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

// Prevent duplicate active tickets for the same customer inside a queue while
// still allowing them to re-join after SERVED / CANCELLED / NO_SHOW / SKIPPED.
ticketSchema.index(
  { queueId: 1, customerId: 1 },
  {
    unique: true,
    name: 'uniq_active_customer_ticket_per_queue',
    partialFilterExpression: {
      status: { $in: [...ACTIVE_TICKET_STATUSES] },
    },
  }
);

// Enforce at most one SERVING ticket per queue at the database level.
ticketSchema.index(
  { queueId: 1 },
  {
    unique: true,
    name: 'uniq_single_serving_ticket_per_queue',
    partialFilterExpression: {
      status: 'SERVING',
    },
  }
);

ticketSchema.index(
  { queueId: 1, ticketNumber: 1 },
  { unique: true, name: 'uniq_queue_ticket_number' }
);
ticketSchema.index(
  { queueId: 1, status: 1, ticketNumber: 1 },
  { name: 'idx_queue_status_call_next' }
);
ticketSchema.index(
  { customerId: 1, createdAt: -1 },
  { name: 'idx_customer_ticket_history' }
);

export const Ticket: Model<TicketDocument> = model<TicketDocument>('Ticket', ticketSchema);
