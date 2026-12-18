export const USER_ROLES = ['CUSTOMER', 'STAFF', 'ADMIN'] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const QUEUE_STATUSES = ['OPEN', 'PAUSED', 'CLOSED'] as const;
export type QueueStatus = (typeof QUEUE_STATUSES)[number];

export const TICKET_STATUSES = [
  'WAITING',
  'CALLED',
  'SERVING',
  'SERVED',
  'SKIPPED',
  'CANCELLED',
  'NO_SHOW',
] as const;
export type TicketStatus = (typeof TICKET_STATUSES)[number];

export const ACTIVE_TICKET_STATUSES = ['WAITING', 'CALLED', 'SERVING'] as const;
export type ActiveTicketStatus = (typeof ACTIVE_TICKET_STATUSES)[number];

export const TERMINAL_TICKET_STATUSES = ['SERVED', 'CANCELLED', 'NO_SHOW'] as const;
export type TerminalTicketStatus = (typeof TERMINAL_TICKET_STATUSES)[number];

export const QUEUE_EVENT_TYPES = [
  'QUEUE_CREATED',
  'QUEUE_OPENED',
  'QUEUE_PAUSED',
  'QUEUE_CLOSED',
  'TICKET_JOINED',
  'TICKET_CALLED',
  'TICKET_SERVING',
  'TICKET_SERVED',
  'TICKET_SKIPPED',
  'TICKET_CANCELLED',
  'TICKET_NO_SHOW',
  'TICKET_RECALLED',
] as const;
export type QueueEventType = (typeof QUEUE_EVENT_TYPES)[number];
