import { Schema, model, type Document, type Model } from 'mongoose';
import { USER_ROLES, type UserRole } from '../constants/enums';

export type AuthProvider = 'local' | 'google';

export interface IUser {
  name: string;
  email: string;
  password?: string;
  role: UserRole;
  authProvider: AuthProvider;
  googleId?: string | null;
  avatarUrl?: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface UserDocument extends IUser, Document {}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const userSchema = new Schema<UserDocument>(
  {
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true,
      minlength: [2, 'Name must be at least 2 characters'],
      maxlength: [100, 'Name cannot exceed 100 characters'],
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      trim: true,
      lowercase: true,
      unique: true,
      match: [EMAIL_REGEX, 'Please provide a valid email address'],
    },
    password: {
      type: String,
      required: function (this: UserDocument) {
        return this.authProvider !== 'google';
      },
      minlength: [8, 'Password must be at least 8 characters'],
      select: false,
    },
    role: {
      type: String,
      enum: {
        values: USER_ROLES,
        message: 'Invalid user role: {VALUE}',
      },
      default: 'CUSTOMER',
      required: true,
    },
    authProvider: {
      type: String,
      enum: {
        values: ['local', 'google'],
        message: 'Invalid auth provider: {VALUE}',
      },
      default: 'local',
      required: true,
    },
    googleId: {
      type: String,
      trim: true,
      default: null,
    },
    avatarUrl: {
      type: String,
      trim: true,
      default: null,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform: (_doc, ret: Record<string, unknown>) => {
        delete ret.password;
        delete ret.__v;
        return ret;
      },
    },
  }
);

userSchema.index({ role: 1 }, { name: 'idx_user_role' });
userSchema.index(
  { googleId: 1 },
  {
    unique: true,
    partialFilterExpression: { googleId: { $type: 'string' } },
    name: 'uniq_user_google_id',
  }
);

export const User: Model<UserDocument> = model<UserDocument>('User', userSchema);
