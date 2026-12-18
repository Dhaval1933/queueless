import type { UserRole } from '../constants/enums';

export interface AuthenticatedUser {
  id: string;
  email: string;
  role: UserRole;
}

export interface BusinessAccessContext {
  businessId: string;
  isOwner: boolean;
  assignedQueues: string[];
}

export interface QueueAccessContext {
  queueId: string;
  businessId: string;
  isOwner: boolean;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
      businessAccess?: BusinessAccessContext;
      queueAccess?: QueueAccessContext;
    }
  }
}

export {};
