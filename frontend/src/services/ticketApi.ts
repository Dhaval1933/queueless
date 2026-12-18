import { apiClient } from './apiClient';
import type { Ticket } from '../types/domain';

/**
 * Ticket lifecycle REST API contract.
 * Connected to live backend routes in later integration stages.
 */
export const ticketApi = {
  joinQueue: async (
    queueId: string,
    payload: { customerNote?: string; priority?: 'NORMAL' | 'PRIORITY'; qrToken?: string },
    idempotencyKey?: string
  ) => {
    const response = await apiClient.post<{ data: Ticket }>(
      `/v1/queues/${queueId}/tickets`,
      payload,
      idempotencyKey ? { headers: { 'Idempotency-Key': idempotencyKey } } : undefined
    );
    return response.data;
  },

  getMyTickets: async () => {
    const response = await apiClient.get<{ data: Ticket[] }>('/v1/tickets/my');
    return response.data;
  },

  getById: async (ticketId: string) => {
    const response = await apiClient.get<{ data: Ticket }>(`/v1/tickets/${ticketId}`);
    return response.data;
  },

  cancel: async (ticketId: string) => {
    const response = await apiClient.post<{ data: Ticket }>(`/v1/tickets/${ticketId}/cancel`);
    return response.data;
  },

  callNext: async (queueId: string, counterLabel: string) => {
    const response = await apiClient.post<{ data: Ticket }>(`/v1/queues/${queueId}/call-next`, {
      counterLabel,
    });
    return response.data;
  },

  serve: async (ticketId: string) => {
    const response = await apiClient.post<{ data: Ticket }>(`/v1/tickets/${ticketId}/serve`);
    return response.data;
  },

  complete: async (ticketId: string) => {
    const response = await apiClient.post<{ data: Ticket }>(`/v1/tickets/${ticketId}/complete`);
    return response.data;
  },

  skip: async (ticketId: string) => {
    const response = await apiClient.post<{ data: Ticket }>(`/v1/tickets/${ticketId}/skip`);
    return response.data;
  },

  markNoShow: async (ticketId: string) => {
    const response = await apiClient.post<{ data: Ticket }>(`/v1/tickets/${ticketId}/no-show`);
    return response.data;
  },
};
