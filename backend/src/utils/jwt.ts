import crypto from 'node:crypto';
import type { CookieOptions } from 'express';
import jwt, { type SignOptions } from 'jsonwebtoken';
import { env } from '../config/env';
import type { UserRole } from '../constants/enums';

export const REFRESH_COOKIE_NAME = 'ql_refresh_token';

export interface AccessTokenPayload {
  sub: string;
  email: string;
  role: UserRole;
  jti: string;
  iat?: number;
  exp?: number;
}

export const signAccessToken = (payload: {
  sub: string;
  email: string;
  role: UserRole;
}): string => {
  return jwt.sign(
    {
      sub: payload.sub,
      email: payload.email,
      role: payload.role,
      jti: crypto.randomUUID(),
    },
    env.jwtAccessSecret,
    {
      algorithm: 'HS256',
      expiresIn: env.jwtAccessExpiresIn as SignOptions['expiresIn'],
    }
  );
};

export const verifyAccessToken = (token: string): AccessTokenPayload => {
  return jwt.verify(token, env.jwtAccessSecret, {
    algorithms: ['HS256'],
  }) as AccessTokenPayload;
};

export const generateOpaqueToken = (): string => crypto.randomBytes(32).toString('hex');

export const hashToken = (rawToken: string): string =>
  crypto.createHash('sha256').update(rawToken).digest('hex');

export const getRefreshCookieOptions = (maxAgeMs: number): CookieOptions => ({
  httpOnly: true,
  secure: env.nodeEnv === 'production' || env.cookieSameSite === 'none',
  sameSite: env.cookieSameSite,
  path: '/api/auth',
  maxAge: maxAgeMs,
});

export const getClearRefreshCookieOptions = (): CookieOptions => ({
  httpOnly: true,
  secure: env.nodeEnv === 'production' || env.cookieSameSite === 'none',
  sameSite: env.cookieSameSite,
  path: '/api/auth',
});
