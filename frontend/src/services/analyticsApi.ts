import { apiClient } from './apiClient';
import type { PeakHeatmapCell, StaffRecommendation } from '../types/domain';

/**
 * Analytics & ML Insights REST API contract.
 * Connected to live backend routes in later integration stages.
 */
export const analyticsApi = {
  getBusinessSummary: async (businessId: string) => {
    const response = await apiClient.get(`/v1/analytics/businesses/${businessId}/summary`);
    return response.data;
  },

  getPeakHours: async (queueId: string) => {
    const response = await apiClient.get<{ data: PeakHeatmapCell[] }>(
      `/v1/analytics/queues/${queueId}/peak-hours`
    );
    return response.data;
  },

  getStaffRecommendations: async (queueId: string) => {
    const response = await apiClient.get<{ data: StaffRecommendation[] }>(
      `/v1/analytics/queues/${queueId}/staff-recommendations`
    );
    return response.data;
  },
};
