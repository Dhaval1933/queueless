import { z } from 'zod';
import { TICKET_STATUSES } from '../constants/enums';
import { objectIdSchema } from './common.validation';

export const ticketIdParamSchema = z.object({
  ticketId: objectIdSchema,
});

export const listQueueTicketsQuerySchema = z.object({
  status: z.enum(TICKET_STATUSES).optional(),
});
