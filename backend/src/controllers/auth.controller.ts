import { Request, Response } from 'express';
import { AppError } from '../middleware/errorHandler';
import { authService } from '../services/auth.service';
import { sendCreated, sendSuccess } from '../utils/apiResponse';
import { asyncHandler } from '../utils/asyncHandler';
import {
  getClearRefreshCookieOptions,
  getRefreshCookieOptions,
  REFRESH_COOKIE_NAME,
} from '../utils/jwt';
import type { GoogleAuthInput, LoginInput, RegisterInput } from '../validations/auth.validation';

export const register = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const result = await authService.register(req.body as RegisterInput);
  res.cookie(
    REFRESH_COOKIE_NAME,
    result.refreshToken,
    getRefreshCookieOptions(result.refreshMaxAgeMs)
  );
  sendCreated(res, {
    user: result.user,
    accessToken: result.accessToken,
  });
});

export const login = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const result = await authService.login(req.body as LoginInput);
  res.cookie(
    REFRESH_COOKIE_NAME,
    result.refreshToken,
    getRefreshCookieOptions(result.refreshMaxAgeMs)
  );
  sendSuccess(res, {
    user: result.user,
    accessToken: result.accessToken,
  });
});

export const googleAuth = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const result = await authService.authenticateWithGoogle(req.body as GoogleAuthInput);
  res.cookie(
    REFRESH_COOKIE_NAME,
    result.refreshToken,
    getRefreshCookieOptions(result.refreshMaxAgeMs)
  );
  const payload = {
    user: result.user,
    accessToken: result.accessToken,
    isNewUser: result.isNewUser,
  };
  if (result.isNewUser) {
    sendCreated(res, payload);
    return;
  }
  sendSuccess(res, payload);
});

export const refresh = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const rawToken = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
  const result = await authService.refreshSession(rawToken);
  res.cookie(
    REFRESH_COOKIE_NAME,
    result.refreshToken,
    getRefreshCookieOptions(result.refreshMaxAgeMs)
  );
  sendSuccess(res, {
    user: result.user,
    accessToken: result.accessToken,
  });
});

export const logout = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const rawToken = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
  await authService.logout(rawToken);
  res.clearCookie(REFRESH_COOKIE_NAME, getClearRefreshCookieOptions());
  sendSuccess(res, { message: 'Signed out successfully' });
});

export const getCurrentUser = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  if (!req.user) {
    throw new AppError('Authentication required', 401, 'UNAUTHENTICATED');
  }
  const profile = await authService.getCurrentUserProfile(req.user.id);
  sendSuccess(res, profile);
});

export const adminAccessCheck = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  sendSuccess(res, {
    authorized: true,
    user: req.user,
  });
});

export const businessAccessCheck = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    sendSuccess(res, {
      authorized: true,
      user: req.user,
      businessAccess: req.businessAccess,
    });
  }
);
