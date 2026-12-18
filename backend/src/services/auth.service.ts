import crypto from 'node:crypto';
import bcrypt from 'bcrypt';
import type { Types } from 'mongoose';
import { env } from '../config/env';
import type { UserRole } from '../constants/enums';
import { AppError } from '../middleware/errorHandler';
import type { UserDocument } from '../models';
import {
  businessRepository,
  businessStaffRepository,
  refreshTokenRepository,
  userRepository,
} from '../repositories';
import { generateOpaqueToken, hashToken, signAccessToken } from '../utils/jwt';
import type { LoginInput, RegisterInput } from '../validations/auth.validation';
import { BaseService } from './base.service';

export interface SafeUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  createdAt: Date;
}

export interface AuthSessionResult {
  user: SafeUser;
  accessToken: string;
  refreshToken: string;
  refreshMaxAgeMs: number;
}

export interface CurrentUserProfile {
  user: SafeUser;
  memberships: {
    ownedBusinessIds: string[];
    staffBusinesses: Array<{
      businessId: string;
      assignedQueues: string[];
    }>;
  };
}

const toSafeUser = (user: UserDocument): SafeUser => ({
  id: String(user._id),
  name: user.name,
  email: user.email,
  role: user.role,
  createdAt: user.createdAt,
});

export class AuthService extends BaseService {
  private async issueSession(
    user: UserDocument,
    familyId: string = crypto.randomUUID()
  ): Promise<AuthSessionResult> {
    const safeUser = toSafeUser(user);
    const accessToken = signAccessToken({
      sub: safeUser.id,
      email: safeUser.email,
      role: safeUser.role,
    });

    const rawRefreshToken = generateOpaqueToken();
    const refreshMaxAgeMs = env.jwtRefreshDays * 24 * 60 * 60 * 1000;
    const expiresAt = new Date(Date.now() + refreshMaxAgeMs);

    await refreshTokenRepository.create({
      userId: user._id as Types.ObjectId,
      tokenHash: hashToken(rawRefreshToken),
      familyId,
      expiresAt,
      revokedAt: null,
    });

    return {
      user: safeUser,
      accessToken,
      refreshToken: rawRefreshToken,
      refreshMaxAgeMs,
    };
  }

  async register(input: RegisterInput): Promise<AuthSessionResult> {
    const existing = await userRepository.findByEmail(input.email);
    if (existing) {
      throw new AppError(
        'An account with this email address already exists',
        409,
        'EMAIL_ALREADY_EXISTS'
      );
    }

    const passwordHash = await bcrypt.hash(input.password, env.bcryptSaltRounds);
    const createdUser = await userRepository.create({
      name: input.name,
      email: input.email,
      password: passwordHash,
      role: input.role,
    });

    return this.issueSession(createdUser);
  }

  async login(input: LoginInput): Promise<AuthSessionResult> {
    const user = await userRepository.findByEmailWithPassword(input.email);
    if (!user) {
      throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
    }

    const passwordMatches = await bcrypt.compare(input.password, user.password);
    if (!passwordMatches) {
      throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
    }

    return this.issueSession(user);
  }

  async refreshSession(rawRefreshToken: string | undefined): Promise<AuthSessionResult> {
    if (!rawRefreshToken) {
      throw new AppError('Refresh token is missing', 401, 'INVALID_REFRESH_TOKEN');
    }

    const tokenHash = hashToken(rawRefreshToken);
    const tokenDoc = await refreshTokenRepository.findByTokenHash(tokenHash);
    if (!tokenDoc) {
      throw new AppError('Invalid refresh session', 401, 'INVALID_REFRESH_TOKEN');
    }

    if (tokenDoc.revokedAt !== null) {
      // Reuse of a rotated token indicates possible theft; revoke the token family.
      await refreshTokenRepository.revokeFamily(tokenDoc.familyId);
      throw new AppError(
        'Refresh session has been revoked. Please sign in again.',
        401,
        'SESSION_REVOKED'
      );
    }

    if (tokenDoc.expiresAt.getTime() <= Date.now()) {
      await refreshTokenRepository.revokeById(String(tokenDoc._id));
      throw new AppError('Refresh session has expired', 401, 'SESSION_EXPIRED');
    }

    await refreshTokenRepository.revokeById(String(tokenDoc._id));

    const user = await userRepository.findById(String(tokenDoc.userId));
    if (!user) {
      throw new AppError('Account no longer exists', 401, 'INVALID_REFRESH_TOKEN');
    }

    return this.issueSession(user, tokenDoc.familyId);
  }

  async logout(rawRefreshToken: string | undefined): Promise<void> {
    if (!rawRefreshToken) return;
    const tokenHash = hashToken(rawRefreshToken);
    const tokenDoc = await refreshTokenRepository.findByTokenHash(tokenHash);
    if (tokenDoc && tokenDoc.revokedAt === null) {
      await refreshTokenRepository.revokeById(String(tokenDoc._id));
    }
  }

  async getCurrentUserProfile(userId: string): Promise<CurrentUserProfile> {
    const userDoc = await userRepository.findById(userId);
    const user = this.assertFound(userDoc, 'User');

    const [ownedBusinesses, staffMemberships] = await Promise.all([
      user.role === 'ADMIN' ? businessRepository.findByOwnerId(userId) : Promise.resolve([]),
      user.role === 'STAFF' ? businessStaffRepository.findByUserId(userId) : Promise.resolve([]),
    ]);

    return {
      user: toSafeUser(user),
      memberships: {
        ownedBusinessIds: ownedBusinesses.map((b) => String(b._id)),
        staffBusinesses: staffMemberships.map((m) => ({
          businessId: String(m.businessId),
          assignedQueues: m.assignedQueues.map((q) => String(q)),
        })),
      },
    };
  }
}

export const authService = new AuthService();
