import { Schema, model, type Document, type Model, type Types } from 'mongoose';

export interface IBusinessStaff {
  businessId: Types.ObjectId;
  userId: Types.ObjectId;
  assignedQueues: Types.ObjectId[];
  createdAt: Date;
  updatedAt: Date;
}

export interface BusinessStaffDocument extends IBusinessStaff, Document {}

const businessStaffSchema = new Schema<BusinessStaffDocument>(
  {
    businessId: {
      type: Schema.Types.ObjectId,
      ref: 'Business',
      required: [true, 'businessId is required'],
    },
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'userId is required'],
    },
    assignedQueues: {
      type: [
        {
          type: Schema.Types.ObjectId,
          ref: 'Queue',
        },
      ],
      default: [],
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

businessStaffSchema.index(
  { businessId: 1, userId: 1 },
  { unique: true, name: 'uniq_business_staff_member' }
);
businessStaffSchema.index({ userId: 1 }, { name: 'idx_staff_user' });
businessStaffSchema.index({ assignedQueues: 1 }, { name: 'idx_staff_assigned_queues' });
businessStaffSchema.index(
  { businessId: 1, assignedQueues: 1 },
  { name: 'idx_staff_business_queues' }
);

export const BusinessStaff: Model<BusinessStaffDocument> = model<BusinessStaffDocument>(
  'BusinessStaff',
  businessStaffSchema
);
