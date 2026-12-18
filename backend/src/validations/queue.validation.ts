import { z } from 'zod';
import { QUEUE_STATUSES } from '../constants/enums';
import { objectIdSchema } from './common.validation';

export const queueIdParamSchema = z.object({
  queueId: objectIdSchema,
});

export const createQueueSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Queue name must be at least 2 characters')
    .max(120, 'Queue name cannot exceed 120 characters'),
  description: z
    .string()
    .trim()
    .max(500, 'Description cannot exceed 500 characters')
    .default(''),
  averageServiceTime: z.coerce
    .number()
    .int('averageServiceTime must be a whole number of seconds')
    .min(10, 'averageServiceTime must be at least 10 seconds')
    .max(14400, 'averageServiceTime cannot exceed 14400 seconds')
    .default(300),
  status: z.enum(QUEUE_STATUSES).default('OPEN'),
});

export const updateQueueSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'Queue name must be at least 2 characters')
      .max(120, 'Queue name cannot exceed 120 characters')
      .optional(),
    description: z
      .string()
      .trim()
      .max(500, 'Description cannot exceed 500 characters')
      .optional(),
    averageServiceTime: z.coerce
      .number()
      .int('averageServiceTime must be a whole number of seconds')
      .min(10, 'averageServiceTime must be at least 10 seconds')
      .max(14400, 'averageServiceTime cannot exceed 14400 seconds')
      .optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided for update',
  });

export const listQueuesQuerySchema = z.object({
  status: z.enum(QUEUE_STATUSES).optional(),
  businessId: objectIdSchema.optional(),
});

export type CreateQueueInput = z.infer<typeof createQueueSchema>;
export type UpdateQueueInput = z.infer<typeof updateQueueSchema>;
