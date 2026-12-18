import { Request, Response } from 'express';
import type { TicketStatus } from '../constants/enums';
import { AppError } from '../middleware/errorHandler';
import { ticketService } from '../services/ticket.service';
import { sendCreated, sendSuccess } from '../utils/apiResponse';
import { asyncHandler } from '../utils/asyncHandler';

const getSingleParam = (value: string | string[] | undefined): string =>
  Array.isArray(value) ? value[0] : (value ?? '');

export const joinQueue = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  if (!req.user) {
    throw new AppError('Authentication required', 401, 'UNAUTHENTICATED');
  }
  const queueId = getSingleParam(req.params.queueId);
  const ticket = await ticketService.joinQueue(queueId, req.user.id);
  sendCreated(res, ticket);
});

export const joinQueueByPublicCode = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw new AppError('Authentication required', 401, 'UNAUTHENTICATED');
    }
    const publicCode = getSingleParam(req.params.publicCode);
    const ticket = await ticketService.joinQueueByPublicCode(publicCode, req.user.id);
    sendCreated(res, ticket);
  }
);

export const getMyTickets = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  if (!req.user) {
    throw new AppError('Authentication required', 401, 'UNAUTHENTICATED');
  }
  const result = await ticketService.getCustomerTickets(req.user.id);
  sendSuccess(res, result);
});

export const getTicketById = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const ticketId = getSingleParam(req.params.ticketId);
  const ticket = await ticketService.getTicketDetails(ticketId);
  sendSuccess(res, ticket);
});

export const listQueueTickets = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const queueId = getSingleParam(req.params.queueId);
    const status =
      typeof req.query.status === 'string' ? (req.query.status as TicketStatus) : undefined;
    const data = await ticketService.listQueueTickets(queueId, status);
    sendSuccess(res, data);
  }
);

export const callNextTicket = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw new AppError('Authentication required', 401, 'UNAUTHENTICATED');
    }
    const queueId = getSingleParam(req.params.queueId);
    const ticket = await ticketService.callNextTicket(queueId, req.user.id);
    sendSuccess(res, ticket);
  }
);

export const startServingTicket = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw new AppError('Authentication required', 401, 'UNAUTHENTICATED');
    }
    const ticketId = getSingleParam(req.params.ticketId);
    const ticket = await ticketService.startServing(ticketId, req.user.id);
    sendSuccess(res, ticket);
  }
);

export const markTicketServed = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw new AppError('Authentication required', 401, 'UNAUTHENTICATED');
    }
    const ticketId = getSingleParam(req.params.ticketId);
    const ticket = await ticketService.markServed(ticketId, req.user.id);
    sendSuccess(res, ticket);
  }
);

export const skipTicket = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  if (!req.user) {
    throw new AppError('Authentication required', 401, 'UNAUTHENTICATED');
  }
  const ticketId = getSingleParam(req.params.ticketId);
  const ticket = await ticketService.skipTicket(ticketId, req.user.id);
  sendSuccess(res, ticket);
});

export const markTicketNoShow = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw new AppError('Authentication required', 401, 'UNAUTHENTICATED');
    }
    const ticketId = getSingleParam(req.params.ticketId);
    const ticket = await ticketService.markNoShow(ticketId, req.user.id);
    sendSuccess(res, ticket);
  }
);

export const cancelTicket = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  if (!req.user) {
    throw new AppError('Authentication required', 401, 'UNAUTHENTICATED');
  }
  const ticketId = getSingleParam(req.params.ticketId);
  const ticket = await ticketService.cancelTicket(ticketId, req.user.id);
  sendSuccess(res, ticket);
});
