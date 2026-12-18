import { apiClient } from './apiClient';
import type { Business } from '../types/domain';

/**
 * Business REST API contract.
 * Connected to live backend routes in later integration stages.
 */
export const businessApi = {
  list: async (params?: { category?: string; search?: string }) => {
    const response = await apiClient.get<{ data: Business[] }>('/v1/businesses', { params });
    return response.data;
  },

  getById: async (businessId: string) => {
    const response = await apiClient.get<{ data: Business }>(`/v1/businesses/${businessId}`);
    return response.data;
  },

  create: async (payload: Partial<Business>) => {
    const response = await apiClient.post<{ data: Business }>('/v1/businesses', payload);
    return response.data;
  },

  update: async (businessId: string, payload: Partial<Business>) => {
    const response = await apiClient.patch<{ data: Business }>(
      `/v1/businesses/${businessId}`,
      payload
    );
    return response.data;
  },
};
