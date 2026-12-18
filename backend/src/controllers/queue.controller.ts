import { Request, Response } from 'express';
import type { QueueStatus } from '../constants/enums';
import { AppError } from '../middleware/errorHandler';
import { queueService } from '../services/queue.service';
import { sendCreated, sendSuccess } from '../utils/apiResponse';
import { asyncHandler } from '../utils/asyncHandler';
import type { CreateQueueInput, UpdateQueueInput } from '../validations/queue.validation';

const getSingleParam = (value: string | string[] | undefined): string =>
  Array.isArray(value) ? value[0] : (value ?? '');

export const listActiveQueues = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const businessId = typeof req.query.businessId === 'string' ? req.query.businessId : undefined;
    const queues = await queueService.listActiveQueues(businessId);
    sendSuccess(res, queues);
  }
);

export const listAssignedQueues = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw new AppError('Authentication required', 401, 'UNAUTHENTICATED');
    }
    const queues = await queueService.listAssignedQueuesForStaff(req.user.id);
    sendSuccess(res, queues);
  }
);

export const listBusinessQueues = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const businessId = getSingleParam(req.params.businessId);
    const status = typeof req.query.status === 'string' ? (req.query.status as QueueStatus) : undefined;
    const queues = await queueService.listBusinessQueues(businessId, status);
    sendSuccess(res, queues);
  }
);

export const getQueueById = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const queueId = getSingleParam(req.params.queueId);
  const queue = await queueService.getQueueById(queueId);
  sendSuccess(res, queue);
});

export const getQueueWaitEstimate = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const queueId = getSingleParam(req.params.queueId);
    const estimate = await queueService.getQueueWaitEstimate(queueId);
    sendSuccess(res, estimate);
  }
);

export const getPublicQueueByCode = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const publicCode = getSingleParam(req.params.publicCode);
    const data = await queueService.getPublicQueueByCode(publicCode);
    sendSuccess(res, data);
  }
);

export const getQueueQr = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const queueId = getSingleParam(req.params.queueId);
  const origin = typeof req.query.origin === 'string' ? req.query.origin : undefined;
  const qr = await queueService.generateQueueQr(queueId, origin);
  sendSuccess(res, qr);
});

export const rotateQueueQr = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  if (!req.user) {
    throw new AppError('Authentication required', 401, 'UNAUTHENTICATED');
  }
  const queueId = getSingleParam(req.params.queueId);
  const origin = typeof req.query.origin === 'string' ? req.query.origin : undefined;
  const qr = await queueService.rotateQueueQr(queueId, req.user.id, origin);
  sendSuccess(res, qr);
});

export const createQueue = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  if (!req.user) {
    throw new AppError('Authentication required', 401, 'UNAUTHENTICATED');
  }
  const businessId = getSingleParam(req.params.businessId);
  const queue = await queueService.createQueue(
    businessId,
    req.user.id,
    req.body as CreateQueueInput
  );
  sendCreated(res, queue);
});

export const updateQueue = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const queueId = getSingleParam(req.params.queueId);
  const queue = await queueService.updateQueue(queueId, req.body as UpdateQueueInput);
  sendSuccess(res, queue);
});

export const activateQueue = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  if (!req.user) {
    throw new AppError('Authentication required', 401, 'UNAUTHENTICATED');
  }
  const queueId = getSingleParam(req.params.queueId);
  const queue = await queueService.activateQueue(queueId, req.user.id);
  sendSuccess(res, queue);
});

export const pauseQueue = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  if (!req.user) {
    throw new AppError('Authentication required', 401, 'UNAUTHENTICATED');
  }
  const queueId = getSingleParam(req.params.queueId);
  const queue = await queueService.pauseQueue(queueId, req.user.id);
  sendSuccess(res, queue);
});

export const resumeQueue = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  if (!req.user) {
    throw new AppError('Authentication required', 401, 'UNAUTHENTICATED');
  }
  const queueId = getSingleParam(req.params.queueId);
  const queue = await queueService.resumeQueue(queueId, req.user.id);
  sendSuccess(res, queue);
});

export const closeQueue = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  if (!req.user) {
    throw new AppError('Authentication required', 401, 'UNAUTHENTICATED');
  }
  const queueId = getSingleParam(req.params.queueId);
  const queue = await queueService.closeQueue(queueId, req.user.id);
  sendSuccess(res, queue);
});
