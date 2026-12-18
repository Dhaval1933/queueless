import { apiClient } from './apiClient';
import type {
  ApiBusiness,
  ApiBusinessStaff,
  ApiQueue,
  CreateBusinessPayload,
  OperatingHour,
  UpdateBusinessPayload,
} from '../types/api';

interface ApiEnvelope<T> {
  success: true;
  data: T;
}

export const businessApi = {
  listPublic: async (search?: string): Promise<ApiBusiness[]> => {
    const response = await apiClient.get<ApiEnvelope<ApiBusiness[]>>('/businesses', {
      params: search ? { search } : undefined,
    });
    return response.data.data;
  },

  listMine: async (): Promise<ApiBusiness[]> => {
    const response = await apiClient.get<ApiEnvelope<ApiBusiness[]>>('/businesses/mine');
    return response.data.data;
  },

  getDetails: async (
    businessId: string
  ): Promise<{ business: ApiBusiness; queues: ApiQueue[] }> => {
    const response = await apiClient.get<
      ApiEnvelope<{ business: ApiBusiness; queues: ApiQueue[] }>
    >(`/businesses/${businessId}`);
    return response.data.data;
  },

  create: async (payload: CreateBusinessPayload): Promise<ApiBusiness> => {
    const response = await apiClient.post<ApiEnvelope<ApiBusiness>>('/businesses', payload);
    return response.data.data;
  },

  update: async (businessId: string, payload: UpdateBusinessPayload): Promise<ApiBusiness> => {
    const response = await apiClient.patch<ApiEnvelope<ApiBusiness>>(
      `/businesses/${businessId}`,
      payload
    );
    return response.data.data;
  },

  updateOperatingHours: async (
    businessId: string,
    operatingHours: OperatingHour[]
  ): Promise<ApiBusiness> => {
    const response = await apiClient.put<ApiEnvelope<ApiBusiness>>(
      `/businesses/${businessId}/operating-hours`,
      { operatingHours }
    );
    return response.data.data;
  },

  listStaff: async (businessId: string): Promise<ApiBusinessStaff[]> => {
    const response = await apiClient.get<ApiEnvelope<ApiBusinessStaff[]>>(
      `/businesses/${businessId}/staff`
    );
    return response.data.data;
  },

  addStaff: async (
    businessId: string,
    payload: { email: string; assignedQueues: string[] }
  ): Promise<ApiBusinessStaff> => {
    const response = await apiClient.post<ApiEnvelope<ApiBusinessStaff>>(
      `/businesses/${businessId}/staff`,
      payload
    );
    return response.data.data;
  },

  assignStaffQueues: async (
    businessId: string,
    staffId: string,
    assignedQueues: string[]
  ): Promise<ApiBusinessStaff> => {
    const response = await apiClient.patch<ApiEnvelope<ApiBusinessStaff>>(
      `/businesses/${businessId}/staff/${staffId}/queues`,
      { assignedQueues }
    );
    return response.data.data;
  },

  removeStaff: async (businessId: string, staffId: string): Promise<void> => {
    await apiClient.delete(`/businesses/${businessId}/staff/${staffId}`);
  },
};
