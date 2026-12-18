import { io, Socket } from 'socket.io-client';
import { env } from '../config/env';

let socketInstance: Socket | null = null;

export const getSocketClient = (): Socket => {
  if (!socketInstance) {
    socketInstance = io(env.socketUrl, {
      autoConnect: false,
      withCredentials: true,
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 15000,
      randomizationFactor: 0.4,
      transports: ['websocket', 'polling'],
    });
  }
  return socketInstance;
};

export const setSocketAuthToken = (token: string | null): void => {
  const socket = getSocketClient();
  socket.auth = token ? { token } : {};
};
