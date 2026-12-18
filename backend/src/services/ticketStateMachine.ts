import type { TicketStatus } from '../constants/enums';
import { AppError } from '../middleware/errorHandler';

const ALLOWED_TICKET_TRANSITIONS: Record<TicketStatus, readonly TicketStatus[]> = {
  WAITING: ['CALLED', 'CANCELLED'],
  CALLED: ['SERVING', 'SKIPPED', 'NO_SHOW'],
  SERVING: ['SERVED'],
  SERVED: [],
  SKIPPED: [],
  CANCELLED: [],
  NO_SHOW: [],
};

export const isValidTicketTransition = (from: TicketStatus, to: TicketStatus): boolean => {
  return ALLOWED_TICKET_TRANSITIONS[from].includes(to);
};

export const assertValidTicketTransition = (from: TicketStatus, to: TicketStatus): void => {
  if (!isValidTicketTransition(from, to)) {
    throw new AppError(
      `Invalid ticket status transition: ${from} -> ${to}`,
      409,
      'INVALID_TICKET_TRANSITION',
      { from, to, allowedNextStatuses: ALLOWED_TICKET_TRANSITIONS[from] }
    );
  }
};
