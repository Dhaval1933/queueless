import { apiClient } from './apiClient';
import type { QueueItem, QueueStatus } from '../types/domain';

/**
 * Queue & QR REST API contract.
 * Connected to live backend routes in later integration stages.
 */
export const queueApi = {
  listByBusiness: async (businessId: string) => {
    const response = await apiClient.get<{ data: QueueItem[] }>(
      `/v1/businesses/${businessId}/queues`
    );
    return response.data;
  },

  getPublicState: async (queueId: string) => {
    const response = await apiClient.get<{ data: QueueItem }>(`/v1/queues/${queueId}/state`);
    return response.data;
  },

  resolveQrToken: async (qrToken: string) => {
    const response = await apiClient.get<{ data: QueueItem }>(`/v1/qr/${qrToken}`);
    return response.data;
  },

  updateStatus: async (queueId: string, status: QueueStatus) => {
    const response = await apiClient.patch<{ data: QueueItem }>(`/v1/queues/${queueId}/status`, {
      status,
    });
    return response.data;
  },

  rotateQr: async (queueId: string) => {
    const response = await apiClient.post<{ data: { qrToken: string } }>(
      `/v1/queues/${queueId}/qr/rotate`
    );
    return response.data;
  },
};
