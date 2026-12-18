import { apiClient } from './apiClient';
import type {
  ApiCustomerTicketsResponse,
  ApiQueueTicketsResponse,
  ApiTicketDetail,
} from '../types/api';
import type { TicketStatus } from '../types/domain';

interface ApiEnvelope<T> {
  success: true;
  data: T;
}

export const ticketApi = {
  joinQueue: async (queueId: string): Promise<ApiTicketDetail> => {
    const response = await apiClient.post<ApiEnvelope<ApiTicketDetail>>(
      `/queues/${queueId}/tickets`
    );
    return response.data.data;
  },

  joinByPublicCode: async (publicCode: string): Promise<ApiTicketDetail> => {
    const response = await apiClient.post<ApiEnvelope<ApiTicketDetail>>(
      `/queues/public/${encodeURIComponent(publicCode)}/join`
    );
    return response.data.data;
  },

  getMyTickets: async (): Promise<ApiCustomerTicketsResponse> => {
    const response = await apiClient.get<ApiEnvelope<ApiCustomerTicketsResponse>>('/tickets/my');
    return response.data.data;
  },

  getById: async (ticketId: string): Promise<ApiTicketDetail> => {
    const response = await apiClient.get<ApiEnvelope<ApiTicketDetail>>(`/tickets/${ticketId}`);
    return response.data.data;
  },

  listQueueTickets: async (
    queueId: string,
    status?: TicketStatus
  ): Promise<ApiQueueTicketsResponse> => {
    const response = await apiClient.get<ApiEnvelope<ApiQueueTicketsResponse>>(
      `/queues/${queueId}/tickets`,
      { params: status ? { status } : undefined }
    );
    return response.data.data;
  },

  cancel: async (ticketId: string): Promise<ApiTicketDetail> => {
    const response = await apiClient.post<ApiEnvelope<ApiTicketDetail>>(
      `/tickets/${ticketId}/cancel`
    );
    return response.data.data;
  },

  callNext: async (queueId: string): Promise<ApiTicketDetail> => {
    const response = await apiClient.post<ApiEnvelope<ApiTicketDetail>>(
      `/queues/${queueId}/call-next`
    );
    return response.data.data;
  },

  serve: async (ticketId: string): Promise<ApiTicketDetail> => {
    const response = await apiClient.post<ApiEnvelope<ApiTicketDetail>>(
      `/tickets/${ticketId}/serve`
    );
    return response.data.data;
  },

  complete: async (ticketId: string): Promise<ApiTicketDetail> => {
    const response = await apiClient.post<ApiEnvelope<ApiTicketDetail>>(
      `/tickets/${ticketId}/complete`
    );
    return response.data.data;
  },

  skip: async (ticketId: string): Promise<ApiTicketDetail> => {
    const response = await apiClient.post<ApiEnvelope<ApiTicketDetail>>(
      `/tickets/${ticketId}/skip`
    );
    return response.data.data;
  },

  markNoShow: async (ticketId: string): Promise<ApiTicketDetail> => {
    const response = await apiClient.post<ApiEnvelope<ApiTicketDetail>>(
      `/tickets/${ticketId}/no-show`
    );
    return response.data.data;
  },
};
