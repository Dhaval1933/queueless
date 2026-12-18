import { Schema, model, type Document, type Model, type Types } from 'mongoose';

export interface OperatingHour {
  dayOfWeek: number;
  openTime: string;
  closeTime: string;
  isClosed: boolean;
}

export interface IBusiness {
  name: string;
  description: string;
  address: string;
  ownerId: Types.ObjectId;
  operatingHours: OperatingHour[];
  createdAt: Date;
  updatedAt: Date;
}

export interface BusinessDocument extends IBusiness, Document {}

const TIME_24H_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;

const operatingHourSchema = new Schema<OperatingHour>(
  {
    dayOfWeek: {
      type: Number,
      required: [true, 'dayOfWeek is required'],
      min: [0, 'dayOfWeek must be between 0 (Sunday) and 6 (Saturday)'],
      max: [6, 'dayOfWeek must be between 0 (Sunday) and 6 (Saturday)'],
      validate: {
        validator: Number.isInteger,
        message: 'dayOfWeek must be an integer',
      },
    },
    openTime: {
      type: String,
      required: [true, 'openTime is required'],
      match: [TIME_24H_REGEX, 'openTime must follow HH:MM 24-hour format'],
    },
    closeTime: {
      type: String,
      required: [true, 'closeTime is required'],
      match: [TIME_24H_REGEX, 'closeTime must follow HH:MM 24-hour format'],
    },
    isClosed: {
      type: Boolean,
      default: false,
    },
  },
  { _id: false }
);

const businessSchema = new Schema<BusinessDocument>(
  {
    name: {
      type: String,
      required: [true, 'Business name is required'],
      trim: true,
      minlength: [2, 'Business name must be at least 2 characters'],
      maxlength: [120, 'Business name cannot exceed 120 characters'],
    },
    description: {
      type: String,
      trim: true,
      maxlength: [1000, 'Description cannot exceed 1000 characters'],
      default: '',
    },
    address: {
      type: String,
      required: [true, 'Business address is required'],
      trim: true,
      minlength: [4, 'Address must be at least 4 characters'],
      maxlength: [300, 'Address cannot exceed 300 characters'],
    },
    ownerId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'ownerId is required'],
    },
    operatingHours: {
      type: [operatingHourSchema],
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

businessSchema.index({ ownerId: 1 }, { name: 'idx_business_owner' });
businessSchema.index({ ownerId: 1, createdAt: -1 }, { name: 'idx_business_owner_recent' });
businessSchema.index({ createdAt: -1 }, { name: 'idx_business_created_at' });
businessSchema.index({ name: 1 }, { name: 'idx_business_name' });
businessSchema.index(
  { ownerId: 1, name: 1 },
  { unique: true, name: 'uniq_owner_business_name' }
);

export const Business: Model<BusinessDocument> = model<BusinessDocument>('Business', businessSchema);
