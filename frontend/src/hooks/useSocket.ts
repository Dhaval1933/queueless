import { useContext, useEffect, useRef } from 'react';
import { SocketContext, type SocketContextValue } from '../context/SocketContext';
import { REALTIME_QUEUE_EVENTS } from '../types/realtime';

export function useSocket(): SocketContextValue {
  const ctx = useContext(SocketContext);
  if (!ctx) {
    throw new Error('useSocket must be used within SocketProvider');
  }
  return ctx;
}

/**
 * Subscribes the mounted view to a queue's Socket.IO room (`join_queue_room`),
 * forwards queue & ticket events to `onRealtimeEvent`, and triggers `'resync'`
 * whenever the socket reconnects or the user triggers manual resync.
 */
export function useQueueRealtime(
  queueId: string | null | undefined,
  onRealtimeEvent: (eventName: string, payload: unknown) => void
): void {
  const { diagnostics, subscribeQueueRoom, subscribeEvent } = useSocket();
  const callbackRef = useRef(onRealtimeEvent);
  callbackRef.current = onRealtimeEvent;

  const mountedResyncGenRef = useRef(diagnostics.resyncGeneration);

  useEffect(() => {
    if (!queueId) return;

    const unsubscribeRoom = subscribeQueueRoom(queueId);
    const unsubEvents = REALTIME_QUEUE_EVENTS.map((eventName) =>
      subscribeEvent(eventName, (payload) => {
        if (
          payload &&
          typeof payload === 'object' &&
          'queueId' in payload &&
          (payload as { queueId?: string }).queueId === queueId
        ) {
          callbackRef.current(eventName, payload);
        }
      })
    );

    return () => {
      unsubscribeRoom();
      unsubEvents.forEach((unsub) => unsub());
    };
  }, [queueId, subscribeQueueRoom, subscribeEvent]);

  useEffect(() => {
    if (!queueId) {
      mountedResyncGenRef.current = diagnostics.resyncGeneration;
      return;
    }
    if (diagnostics.resyncGeneration > mountedResyncGenRef.current) {
      mountedResyncGenRef.current = diagnostics.resyncGeneration;
      callbackRef.current('resync', null);
    }
  }, [queueId, diagnostics.resyncGeneration]);
}
