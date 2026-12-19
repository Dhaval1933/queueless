import crypto from 'node:crypto';
import bcrypt from 'bcrypt';
import { OAuth2Client } from 'google-auth-library';
import type { Types } from 'mongoose';
import { env } from '../config/env';
import type { UserRole } from '../constants/enums';
import { AppError } from '../middleware/errorHandler';
import type { AuthProvider, UserDocument } from '../models';
import {
  businessRepository,
  businessStaffRepository,
  refreshTokenRepository,
  userRepository,
} from '../repositories';
import { generateOpaqueToken, hashToken, signAccessToken } from '../utils/jwt';
import type { GoogleAuthInput, LoginInput, RegisterInput } from '../validations/auth.validation';
import { BaseService } from './base.service';

export interface SafeUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  authProvider: AuthProvider;
  avatarUrl: string | null;
  createdAt: Date;
}

export interface GoogleTokenPayload {
  sub: string;
  email: string;
  emailVerified: boolean;
  name?: string;
  picture?: string;
}

export type GoogleIdTokenVerifier = (idToken: string) => Promise<GoogleTokenPayload>;

const googleOAuthClient = new OAuth2Client();

const verifyGoogleIdToken: GoogleIdTokenVerifier = async (idToken: string) => {
  const ticket = await googleOAuthClient.verifyIdToken({
    idToken,
    audience: env.googleClientId,
  });
  const payload = ticket.getPayload();
  if (!payload || !payload.sub || !payload.email) {
    throw new AppError('Invalid or incomplete Google token payload', 401, 'INVALID_GOOGLE_TOKEN');
  }
  return {
    sub: payload.sub,
    email: payload.email,
    emailVerified: Boolean(payload.email_verified),
    name: payload.name,
    picture: payload.picture,
  };
};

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
  authProvider: user.authProvider ?? 'local',
  avatarUrl: user.avatarUrl ?? null,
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

    if (!user.password) {
      throw new AppError(
        'This account uses Google Sign-In. Please continue with Google.',
        401,
        'GOOGLE_AUTH_ONLY'
      );
    }

    const passwordMatches = await bcrypt.compare(input.password, user.password);
    if (!passwordMatches) {
      throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
    }

    return this.issueSession(user);
  }

  async authenticateWithGoogle(
    input: GoogleAuthInput,
    verifier?: GoogleIdTokenVerifier
  ): Promise<AuthSessionResult & { isNewUser: boolean }> {
    if (!verifier && !env.googleClientId) {
      throw new AppError(
        'Google Sign-In is not configured on the server',
        503,
        'GOOGLE_AUTH_NOT_CONFIGURED'
      );
    }

    let payload: GoogleTokenPayload;
    try {
      payload = await (verifier ? verifier(input.credential) : verifyGoogleIdToken(input.credential));
    } catch (error) {
      if (error instanceof AppError) {
        throw error;
      }
      throw new AppError('Invalid or expired Google credential', 401, 'INVALID_GOOGLE_TOKEN');
    }

    if (!payload.sub || !payload.email) {
      throw new AppError('Invalid or incomplete Google token payload', 401, 'INVALID_GOOGLE_TOKEN');
    }

    if (!payload.emailVerified) {
      throw new AppError(
        'Your Google account email must be verified to sign in',
        401,
        'GOOGLE_EMAIL_UNVERIFIED'
      );
    }

    const normalizedEmail = payload.email.trim().toLowerCase();
    const existingByGoogleId = await userRepository.findByGoogleId(payload.sub);
    const existing = existingByGoogleId ?? (await userRepository.findByEmail(normalizedEmail));

    if (existing) {
      let dirty = false;
      if (!existing.googleId) {
        existing.googleId = payload.sub;
        dirty = true;
      }
      if (!existing.avatarUrl && payload.picture) {
        existing.avatarUrl = payload.picture;
        dirty = true;
      }
      if (dirty) {
        await existing.save();
      }
      // Preserve existing user's role to prevent privilege escalation via Google sign-in.
      const session = await this.issueSession(existing);
      return { ...session, isNewUser: false };
    }

    const fallbackName = normalizedEmail.split('@')[0]?.replace(/[._-]+/g, ' ').trim() || 'User';
    const rawName = payload.name?.trim() || fallbackName;
    const safeName = (rawName.length >= 2 ? rawName : `${rawName} User`).slice(0, 100);

    const createdUser = await userRepository.create({
      name: safeName,
      email: normalizedEmail,
      authProvider: 'google',
      googleId: payload.sub,
      avatarUrl: payload.picture ?? null,
      role: input.role ?? 'CUSTOMER',
    });

    const session = await this.issueSession(createdUser);
    return { ...session, isNewUser: true };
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
