import mongoose from 'mongoose';
import type { Server as SocketIOServer } from 'socket.io';
import { ACTIVE_TICKET_STATUSES } from '../constants/enums';
import { Ticket } from '../models';
import { ticketService } from '../services/ticket.service';
import { buildSanitizedQueueSnapshot } from './emitter';
import {
  authorizeQueueRoomJoin,
  getAuthorizedBusinessRoomsForUser,
  getQueueCustomerRoom,
  getQueueStaffRoom,
  getUserRoom,
} from './rooms';
import type {
  ClientToServerEvents,
  PingAckPayload,
  PingRequestPayload,
  QueueSyncAck,
  ServerToClientEvents,
  SocketData,
  TypedSocket,
} from './types';

function resolveServerTimestamp(): string {
  return new Date().toISOString();
}

export function registerSocketHandlers(
  io: SocketIOServer<
    ClientToServerEvents,
    ServerToClientEvents,
    Record<string, never>,
    SocketData
  >
): void {
  io.on('connection', async (rawSocket) => {
    const socket = rawSocket as TypedSocket;
    const user = socket.data.user;

    if (!user) {
      socket.disconnect(true);
      return;
    }

    try {
      await socket.join(getUserRoom(user.id));
      const businessRooms = await getAuthorizedBusinessRoomsForUser(user);
      if (businessRooms.length > 0) {
        await socket.join(businessRooms);
      }
    } catch (err) {
      console.error(`[socket] Failed to initialize user/business rooms for ${socket.id}:`, err);
    }

    socket.emit('connection_status', {
      status: 'connected',
      socketId: socket.id,
      userId: user.id,
      role: user.role,
      serverTimestamp: resolveServerTimestamp(),
    });

    socket.on('join_queue_room', async (payload, ack) => {
      const queueId = typeof payload?.queueId === 'string' ? payload.queueId.trim() : '';
      try {
        const auth = await authorizeQueueRoomJoin(user, queueId);
        if (!auth.ok) {
          ack?.({
            ok: false,
            code: auth.code,
            message: auth.message,
          });
          return;
        }

        const alreadyJoined = socket.rooms.has(auth.room);
        if (!alreadyJoined) {
          await socket.join(auth.room);
        }

        socket.emit('connection_status', {
          status: 'subscribed',
          socketId: socket.id,
          userId: user.id,
          role: user.role,
          room: auth.room,
          channel: auth.channel,
          serverTimestamp: resolveServerTimestamp(),
        });

        ack?.({
          ok: true,
          room: auth.room,
          channel: auth.channel,
          alreadyJoined,
        });
      } catch (err) {
        console.error('[socket] Error in join_queue_room:', err);
        ack?.({
          ok: false,
          code: 'ROOM_JOIN_FAILED',
          message: 'Unable to subscribe to queue room',
        });
      }
    });

    socket.on('leave_queue_room', async (payload, ack) => {
      const queueId = typeof payload?.queueId === 'string' ? payload.queueId.trim() : '';
      if (!queueId || !mongoose.Types.ObjectId.isValid(queueId)) {
        ack?.({
          ok: false,
          code: 'INVALID_IDENTIFIER',
          message: 'Invalid queue identifier',
        });
        return;
      }

      const customerRoom = getQueueCustomerRoom(queueId);
      const staffRoom = getQueueStaffRoom(queueId);
      let leftRoom: string | undefined;

      if (socket.rooms.has(customerRoom)) {
        await socket.leave(customerRoom);
        leftRoom = customerRoom;
      }
      if (socket.rooms.has(staffRoom)) {
        await socket.leave(staffRoom);
        leftRoom = staffRoom;
      }

      socket.emit('connection_status', {
        status: 'unsubscribed',
        socketId: socket.id,
        userId: user.id,
        role: user.role,
        room: leftRoom,
        serverTimestamp: resolveServerTimestamp(),
      });

      ack?.({ ok: true });
    });

    socket.on('request_queue_sync', async (payload, ack) => {
      const queueId = typeof payload?.queueId === 'string' ? payload.queueId.trim() : '';
      try {
        const auth = await authorizeQueueRoomJoin(user, queueId);
        if (!auth.ok) {
          ack?.({
            ok: false,
            code: auth.code,
            message: auth.message,
          });
          return;
        }

        const snapshot = await buildSanitizedQueueSnapshot(queueId);
        if (!snapshot) {
          ack?.({
            ok: false,
            code: 'NOT_FOUND',
            message: 'Queue not found',
          });
          return;
        }

        if (auth.channel === 'staff') {
          const data = await ticketService.listQueueTickets(queueId);
          const response: QueueSyncAck = {
            ok: true,
            channel: 'staff',
            queue: snapshot,
            tickets: data.tickets,
            nowServing: data.nowServing,
            serverTimestamp: resolveServerTimestamp(),
          };
          ack?.(response);
          return;
        }

        const activeTicketDoc = await Ticket.findOne({
          queueId,
          customerId: user.id,
          status: { $in: [...ACTIVE_TICKET_STATUSES] },
        }).exec();

        const myTicket = activeTicketDoc
          ? await ticketService.getTicketDetails(String(activeTicketDoc._id))
          : null;

        const response: QueueSyncAck = {
          ok: true,
          channel: 'customer',
          queue: snapshot,
          myTicket,
          serverTimestamp: resolveServerTimestamp(),
        };
        ack?.(response);
      } catch (err) {
        console.error('[socket] Error in request_queue_sync:', err);
        ack?.({
          ok: false,
          code: 'SYNC_FAILED',
          message: 'Unable to synchronize queue state',
        });
      }
    });

    socket.on('ping', (payload: PingRequestPayload, ack?: (res: PingAckPayload) => void) => {
      const clientSentAt =
        typeof payload?.clientSentAt === 'number' && Number.isFinite(payload.clientSentAt)
          ? payload.clientSentAt
          : Date.now();
      ack?.({
        ok: true,
        clientSentAt,
        serverReceivedAt: Date.now(),
        serverTimestamp: resolveServerTimestamp(),
      });
    });

    socket.on('disconnect', (reason) => {
      if (process.env.NODE_ENV !== 'test') {
        console.log(`[socket] Client disconnected: ${socket.id} (${reason})`);
      }
    });
  });
}
