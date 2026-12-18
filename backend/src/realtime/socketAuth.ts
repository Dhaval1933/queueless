import jwt from 'jsonwebtoken';
import type { Socket } from 'socket.io';
import { USER_ROLES } from '../constants/enums';
import { verifyAccessToken } from '../utils/jwt';
import type { SocketUser } from './types';

function extractSocketToken(socket: Socket): string | null {
  const authToken = socket.handshake.auth?.token;
  if (typeof authToken === 'string' && authToken.trim().length > 0) {
    return authToken.trim();
  }

  const authHeader = socket.handshake.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    const bearer = authHeader.slice('Bearer '.length).trim();
    if (bearer.length > 0) {
      return bearer;
    }
  }

  return null;
}

/**
 * Authenticates Socket.IO handshakes using the same JWT access-token rules
 * as HTTP REST authentication (`authenticate` middleware).
 */
export const socketAuthMiddleware = (
  socket: Socket,
  next: (err?: Error) => void
): void => {
  const token = extractSocketToken(socket);
  if (!token) {
    next(new Error('UNAUTHENTICATED'));
    return;
  }

  try {
    const payload = verifyAccessToken(token);
    if (!payload.sub || !payload.email || !USER_ROLES.includes(payload.role)) {
      next(new Error('INVALID_TOKEN'));
      return;
    }

    const socketUser: SocketUser = {
      id: payload.sub,
      email: payload.email,
      role: payload.role,
    };
    socket.data.user = socketUser;
    next();
  } catch (err) {
    if (err instanceof jwt.TokenExpiredError) {
      next(new Error('TOKEN_EXPIRED'));
      return;
    }
    next(new Error('INVALID_TOKEN'));
  }
};
