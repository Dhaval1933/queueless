import { Server as HttpServer } from 'node:http';
import { Server as SocketIOServer } from 'socket.io';
import { registerSocketHandlers } from '../realtime/handlers';
import { socketAuthMiddleware } from '../realtime/socketAuth';
import type {
  ClientToServerEvents,
  ServerToClientEvents,
  SocketData,
} from '../realtime/types';
import { env } from './env';

export type TypedSocketIOServer = SocketIOServer<
  ClientToServerEvents,
  ServerToClientEvents,
  Record<string, never>,
  SocketData
>;

let io: TypedSocketIOServer | null = null;

export const initSocketServer = (httpServer: HttpServer): TypedSocketIOServer => {
  io = new SocketIOServer<
    ClientToServerEvents,
    ServerToClientEvents,
    Record<string, never>,
    SocketData
  >(httpServer, {
    cors: {
      origin: (requestOrigin, callback) => {
        if (!requestOrigin || env.corsOrigins.includes(requestOrigin)) {
          callback(null, true);
          return;
        }
        callback(new Error('CORS_ORIGIN_FORBIDDEN'), false);
      },
      credentials: true,
    },
    pingInterval: 15000,
    pingTimeout: 10000,
    transports: ['websocket', 'polling'],
  });

  io.use(socketAuthMiddleware);
  registerSocketHandlers(io);

  return io;
};

export const getSocketServer = (): TypedSocketIOServer => {
  if (!io) {
    throw new Error('Socket.IO server has not been initialized');
  }
  return io;
};

export const getSocketServerOrNull = (): TypedSocketIOServer | null => io;

export const closeSocketServer = async (): Promise<void> => {
  if (!io) return;
  const serverToClose = io;
  io = null;
  await new Promise<void>((resolve) => {
    serverToClose.close(() => resolve());
  });
};
