export type UserRole = 'CUSTOMER' | 'STAFF' | 'ADMIN';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  authProvider?: 'local' | 'google';
  avatarUrl?: string | null;
  createdAt: string;
}

export interface AuthMemberships {
  ownedBusinessIds: string[];
  staffBusinesses: Array<{
    businessId: string;
    assignedQueues: string[];
  }>;
}

export interface AuthSessionResponse {
  success: true;
  data: {
    user: AuthUser;
    accessToken: string;
  };
}

export interface AuthProfileResponse {
  success: true;
  data: {
    user: AuthUser;
    memberships: AuthMemberships;
  };
}

export interface RegisterInput {
  name: string;
  email: string;
  password: string;
  role: UserRole;
}

export interface LoginInput {
  email: string;
  password: string;
}

export interface GoogleAuthInput {
  credential: string;
  role?: UserRole;
}
