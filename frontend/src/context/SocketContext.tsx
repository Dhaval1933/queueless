import {
  createContext,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useAuth } from '../hooks/useAuth';
import { getAccessToken, refreshAccessToken } from '../services/apiClient';
import { getSocketClient, setSocketAuthToken } from '../services/socketClient';
import type {
  NetworkDiagnosticsState,
  NetworkQuality,
  SocketConnectionState,
  TransportKind,
} from '../types/realtime';

interface PingAckResponse {
  ok: boolean;
  clientSentAt: number;
  serverReceivedAt: number;
  serverTimestamp: string;
}

interface RoomAckResponse {
  ok: boolean;
  room?: string;
  channel?: 'customer' | 'staff';
  alreadyJoined?: boolean;
  code?: string;
  message?: string;
}

export interface SocketContextValue {
  diagnostics: NetworkDiagnosticsState;
  subscribeQueueRoom: (queueId: string) => () => void;
  subscribeEvent: (eventName: string, handler: (payload: unknown) => void) => () => void;
  requestQueueSync: (queueId: string) => Promise<unknown>;
  measurePingNow: () => Promise<number | null>;
  triggerResync: () => void;
  reconnectNow: () => void;
}

export const SocketContext = createContext<SocketContextValue | null>(null);

const PING_INTERVAL_MS = 10000;
const PING_WINDOW_SIZE = 5;

function computeQuality(
  state: SocketConnectionState,
  latencyMs: number | null
): NetworkQuality {
  if (state === 'offline' || state === 'disconnected') {
    return 'OFFLINE';
  }
  if (state === 'reconnecting' || state === 'connecting') {
    return 'DEGRADED';
  }
  if (latencyMs !== null && latencyMs >= 250) {
    return 'DEGRADED';
  }
  return 'GOOD';
}

export function SocketProvider({ children }: { children: ReactNode }) {
  const { isAuthenticated, user } = useAuth();

  const [connectionState, setConnectionState] = useState<SocketConnectionState>(() =>
    typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'disconnected'
  );
  const [transport, setTransport] = useState<TransportKind>('none');
  const [latencyMs, setLatencyMs] = useState<number | null>(null);
  const [avgLatencyMs, setAvgLatencyMs] = useState<number | null>(null);
  const [reconnectAttempts, setReconnectAttempts] = useState(0);
  const [lastConnectedAt, setLastConnectedAt] = useState<string | null>(null);
  const [lastPingAt, setLastPingAt] = useState<string | null>(null);
  const [lastSyncAt, setLastSyncAt] = useState<string | null>(null);
  const [resyncGeneration, setResyncGeneration] = useState(0);
  const [activeQueueRoomCount, setActiveQueueRoomCount] = useState(0);

  const activeRoomsRef = useRef<Map<string, number>>(new Map());
  const pingHistoryRef = useRef<number[]>([]);
  const hadConnectedOnceRef = useRef(false);
  const isRefreshingSocketTokenRef = useRef(false);

  const measurePingNow = useCallback((): Promise<number | null> => {
    const socket = getSocketClient();
    if (!socket.connected) {
      return Promise.resolve(null);
    }

    const clientSentAt = Date.now();
    return new Promise((resolve) => {
      socket.timeout(5000).emit(
        'ping',
        { clientSentAt },
        (err: Error | null, ack?: PingAckResponse) => {
          if (err || !ack?.ok) {
            resolve(null);
            return;
          }
          const rtt = Math.max(0, Date.now() - clientSentAt);
          const nextHistory = [...pingHistoryRef.current, rtt].slice(-PING_WINDOW_SIZE);
          pingHistoryRef.current = nextHistory;
          const mean = Math.round(
            nextHistory.reduce((sum, sample) => sum + sample, 0) / nextHistory.length
          );
          setLatencyMs(rtt);
          setAvgLatencyMs(mean);
          setLastPingAt(new Date().toISOString());
          resolve(rtt);
        }
      );
    });
  }, []);

  const joinRoomWithAck = useCallback((queueId: string) => {
    const socket = getSocketClient();
    if (!socket.connected) return;
    socket.emit('join_queue_room', { queueId }, (ack?: RoomAckResponse) => {
      if (ack?.ok) {
        setLastSyncAt(new Date().toISOString());
      }
    });
  }, []);

  useEffect(() => {
    const socket = getSocketClient();

    const syncTransportLabel = () => {
      const name = socket.io.engine?.transport?.name;
      if (name === 'websocket' || name === 'polling') {
        setTransport(name);
      } else {
        setTransport('none');
      }
    };

    const onConnect = () => {
      setConnectionState('connected');
      setReconnectAttempts(0);
      setLastConnectedAt(new Date().toISOString());
      syncTransportLabel();

      socket.io.engine?.on('upgrade', () => {
        syncTransportLabel();
      });

      // Rejoin every active ref-counted queue room cleanly (idempotent on server)
      activeRoomsRef.current.forEach((_count, queueId) => {
        joinRoomWithAck(queueId);
      });

      if (hadConnectedOnceRef.current) {
        setResyncGeneration((prev) => prev + 1);
      }
      hadConnectedOnceRef.current = true;
      void measurePingNow();
    };

    const onDisconnect = () => {
      setTransport('none');
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setConnectionState('offline');
      } else {
        setConnectionState('disconnected');
      }
    };

    const onConnectError = (err: Error) => {
      const msg = err?.message || '';
      if ((msg === 'TOKEN_EXPIRED' || msg === 'UNAUTHENTICATED') && !isRefreshingSocketTokenRef.current) {
        isRefreshingSocketTokenRef.current = true;
        void refreshAccessToken()
          .then((nextToken) => {
            if (nextToken) {
              setSocketAuthToken(nextToken);
              socket.connect();
            }
          })
          .finally(() => {
            isRefreshingSocketTokenRef.current = false;
          });
      }
      setConnectionState(
        typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'reconnecting'
      );
    };

    const onReconnectAttempt = (attempt: number) => {
      setReconnectAttempts(attempt);
      setConnectionState('reconnecting');
    };

    const onReconnectFailed = () => {
      setConnectionState('disconnected');
    };

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('connect_error', onConnectError);
    socket.io.on('reconnect_attempt', onReconnectAttempt);
    socket.io.on('reconnect_failed', onReconnectFailed);

    const handleOnline = () => {
      if (isAuthenticated) {
        setConnectionState('reconnecting');
        setSocketAuthToken(getAccessToken());
        if (!socket.connected) {
          socket.connect();
        }
      }
    };

    const handleOffline = () => {
      setConnectionState('offline');
      setTransport('none');
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('connect_error', onConnectError);
      socket.io.off('reconnect_attempt', onReconnectAttempt);
      socket.io.off('reconnect_failed', onReconnectFailed);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [isAuthenticated, joinRoomWithAck, measurePingNow]);

  // Connect / disconnect lifecycle synchronized with auth state
  useEffect(() => {
    const socket = getSocketClient();

    if (!isAuthenticated || !user) {
      activeRoomsRef.current.clear();
      setActiveQueueRoomCount(0);
      hadConnectedOnceRef.current = false;
      pingHistoryRef.current = [];
      setLatencyMs(null);
      setAvgLatencyMs(null);
      setReconnectAttempts(0);
      setTransport('none');
      setConnectionState(
        typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'disconnected'
      );
      if (socket.connected || socket.active) {
        socket.disconnect();
      }
      return;
    }

    const token = getAccessToken();
    setSocketAuthToken(token);
    if (!socket.connected) {
      setConnectionState('connecting');
      socket.connect();
    }
  }, [isAuthenticated, user]);

  // Periodic application-level heartbeat ping
  useEffect(() => {
    if (!isAuthenticated || connectionState !== 'connected') {
      return;
    }

    const timer = window.setInterval(() => {
      void measurePingNow();
    }, PING_INTERVAL_MS);

    return () => window.clearInterval(timer);
  }, [isAuthenticated, connectionState, measurePingNow]);

  const subscribeQueueRoom = useCallback(
    (queueId: string): (() => void) => {
      const normalized = queueId.trim();
      if (!normalized) {
        return () => {};
      }

      const currentCount = activeRoomsRef.current.get(normalized) ?? 0;
      activeRoomsRef.current.set(normalized, currentCount + 1);
      setActiveQueueRoomCount(activeRoomsRef.current.size);

      if (currentCount === 0) {
        joinRoomWithAck(normalized);
      }

      return () => {
        const nextCount = (activeRoomsRef.current.get(normalized) ?? 1) - 1;
        if (nextCount <= 0) {
          activeRoomsRef.current.delete(normalized);
          setActiveQueueRoomCount(activeRoomsRef.current.size);
          const socket = getSocketClient();
          if (socket.connected) {
            socket.emit('leave_queue_room', { queueId: normalized });
          }
        } else {
          activeRoomsRef.current.set(normalized, nextCount);
        }
      };
    },
    [joinRoomWithAck]
  );

  const subscribeEvent = useCallback(
    (eventName: string, handler: (payload: unknown) => void): (() => void) => {
      const socket = getSocketClient();
      socket.on(eventName, handler);
      return () => {
        socket.off(eventName, handler);
      };
    },
    []
  );

  const requestQueueSync = useCallback((queueId: string): Promise<unknown> => {
    const socket = getSocketClient();
    if (!socket.connected) {
      return Promise.resolve({ ok: false, code: 'SOCKET_DISCONNECTED' });
    }
    return new Promise((resolve) => {
      socket.timeout(6000).emit(
        'request_queue_sync',
        { queueId },
        (err: Error | null, res?: unknown) => {
          if (err) {
            resolve({ ok: false, code: 'SYNC_TIMEOUT' });
            return;
          }
          setLastSyncAt(new Date().toISOString());
          resolve(res);
        }
      );
    });
  }, []);

  const triggerResync = useCallback(() => {
    setLastSyncAt(new Date().toISOString());
    setResyncGeneration((prev) => prev + 1);
  }, []);

  const reconnectNow = useCallback(() => {
    const socket = getSocketClient();
    setSocketAuthToken(getAccessToken());
    if (!socket.connected) {
      setConnectionState('connecting');
      socket.connect();
    } else {
      void measurePingNow();
      setResyncGeneration((prev) => prev + 1);
    }
  }, [measurePingNow]);

  const diagnostics = useMemo<NetworkDiagnosticsState>(
    () => ({
      connectionState,
      transport,
      latencyMs,
      avgLatencyMs,
      reconnectAttempts,
      lastConnectedAt,
      lastPingAt,
      lastSyncAt,
      quality: computeQuality(connectionState, latencyMs),
      resyncGeneration,
      activeQueueRoomCount,
    }),
    [
      connectionState,
      transport,
      latencyMs,
      avgLatencyMs,
      reconnectAttempts,
      lastConnectedAt,
      lastPingAt,
      lastSyncAt,
      resyncGeneration,
      activeQueueRoomCount,
    ]
  );

  const value = useMemo<SocketContextValue>(
    () => ({
      diagnostics,
      subscribeQueueRoom,
      subscribeEvent,
      requestQueueSync,
      measurePingNow,
      triggerResync,
      reconnectNow,
    }),
    [
      diagnostics,
      subscribeQueueRoom,
      subscribeEvent,
      requestQueueSync,
      measurePingNow,
      triggerResync,
      reconnectNow,
    ]
  );

  return <SocketContext.Provider value={value}>{children}</SocketContext.Provider>;
}
