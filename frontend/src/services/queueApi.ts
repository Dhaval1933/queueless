import { apiClient } from './apiClient';
import type {
  ApiPublicQueueInfo,
  ApiQueue,
  ApiQueueQrResponse,
  CreateQueuePayload,
  UpdateQueuePayload,
} from '../types/api';
import type { QueueStatus } from '../types/domain';

interface ApiEnvelope<T> {
  success: true;
  data: T;
}

export const queueApi = {
  listActive: async (businessId?: string): Promise<ApiQueue[]> => {
    const response = await apiClient.get<ApiEnvelope<ApiQueue[]>>('/queues/active', {
      params: businessId ? { businessId } : undefined,
    });
    return response.data.data;
  },

  listAssigned: async (): Promise<ApiQueue[]> => {
    const response = await apiClient.get<ApiEnvelope<ApiQueue[]>>('/queues/assigned');
    return response.data.data;
  },

  listByBusiness: async (businessId: string, status?: QueueStatus): Promise<ApiQueue[]> => {
    const response = await apiClient.get<ApiEnvelope<ApiQueue[]>>(
      `/businesses/${businessId}/queues`,
      { params: status ? { status } : undefined }
    );
    return response.data.data;
  },

  getById: async (queueId: string): Promise<ApiQueue> => {
    const response = await apiClient.get<ApiEnvelope<ApiQueue>>(`/queues/${queueId}`);
    return response.data.data;
  },

  getPublicByCode: async (publicCode: string): Promise<ApiPublicQueueInfo> => {
    const response = await apiClient.get<ApiEnvelope<ApiPublicQueueInfo>>(
      `/queues/public/${encodeURIComponent(publicCode)}`
    );
    return response.data.data;
  },

  getQr: async (queueId: string, origin?: string): Promise<ApiQueueQrResponse> => {
    const response = await apiClient.get<ApiEnvelope<ApiQueueQrResponse>>(
      `/queues/${queueId}/qr`,
      { params: origin ? { origin } : undefined }
    );
    return response.data.data;
  },

  rotateQr: async (queueId: string, origin?: string): Promise<ApiQueueQrResponse> => {
    const response = await apiClient.post<ApiEnvelope<ApiQueueQrResponse>>(
      `/queues/${queueId}/qr/rotate`,
      undefined,
      { params: origin ? { origin } : undefined }
    );
    return response.data.data;
  },

  getManaged: async (queueId: string): Promise<ApiQueue> => {
    const response = await apiClient.get<ApiEnvelope<ApiQueue>>(`/queues/${queueId}/manage`);
    return response.data.data;
  },

  create: async (businessId: string, payload: CreateQueuePayload): Promise<ApiQueue> => {
    const response = await apiClient.post<ApiEnvelope<ApiQueue>>(
      `/businesses/${businessId}/queues`,
      payload
    );
    return response.data.data;
  },

  update: async (queueId: string, payload: UpdateQueuePayload): Promise<ApiQueue> => {
    const response = await apiClient.patch<ApiEnvelope<ApiQueue>>(`/queues/${queueId}`, payload);
    return response.data.data;
  },

  activate: async (queueId: string): Promise<ApiQueue> => {
    const response = await apiClient.post<ApiEnvelope<ApiQueue>>(`/queues/${queueId}/activate`);
    return response.data.data;
  },

  pause: async (queueId: string): Promise<ApiQueue> => {
    const response = await apiClient.post<ApiEnvelope<ApiQueue>>(`/queues/${queueId}/pause`);
    return response.data.data;
  },

  resume: async (queueId: string): Promise<ApiQueue> => {
    const response = await apiClient.post<ApiEnvelope<ApiQueue>>(`/queues/${queueId}/resume`);
    return response.data.data;
  },

  close: async (queueId: string): Promise<ApiQueue> => {
    const response = await apiClient.post<ApiEnvelope<ApiQueue>>(`/queues/${queueId}/close`);
    return response.data.data;
  },
};
