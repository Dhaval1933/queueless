import { apiClient } from './apiClient';
import type {
  ApiBusinessAnalyticsDashboard,
  ApiMlServiceStatus,
  ApiQueueWaitAnalytics,
  ApiQueueWaitEstimate,
} from '../types/api';

interface ApiEnvelope<T> {
  success: true;
  data: T;
}

export interface BusinessBiFilterParams {
  queueId?: string;
  startDate?: string;
  endDate?: string;
  days?: number;
}

export const analyticsApi = {
  getQueueWaitEstimate: async (queueId: string): Promise<ApiQueueWaitEstimate> => {
    const response = await apiClient.get<ApiEnvelope<ApiQueueWaitEstimate>>(
      `/queues/${queueId}/wait-estimate`
    );
    return response.data.data;
  },

  getQueueWaitAccuracy: async (queueId: string, days = 30): Promise<ApiQueueWaitAnalytics> => {
    const response = await apiClient.get<ApiEnvelope<ApiQueueWaitAnalytics>>(
      `/analytics/queues/${queueId}/wait-accuracy`,
      { params: { days } }
    );
    return response.data.data;
  },

  getMlStatus: async (): Promise<ApiMlServiceStatus> => {
    const response = await apiClient.get<ApiEnvelope<ApiMlServiceStatus>>('/analytics/ml-status');
    return response.data.data;
  },

  getBusinessDashboard: async (
    businessId: string,
    params: BusinessBiFilterParams = {}
  ): Promise<ApiBusinessAnalyticsDashboard> => {
    const response = await apiClient.get<ApiEnvelope<ApiBusinessAnalyticsDashboard>>(
      `/analytics/businesses/${businessId}/dashboard`,
      {
        params: {
          ...(params.queueId ? { queueId: params.queueId } : {}),
          ...(params.startDate ? { startDate: params.startDate } : {}),
          ...(params.endDate ? { endDate: params.endDate } : {}),
          ...(params.days ? { days: params.days } : {}),
        },
      }
    );
    return response.data.data;
  },

  downloadBusinessCsv: async (
    businessId: string,
    params: BusinessBiFilterParams = {}
  ): Promise<void> => {
    const response = await apiClient.get<Blob>(
      `/analytics/businesses/${businessId}/export.csv`,
      {
        params: {
          ...(params.queueId ? { queueId: params.queueId } : {}),
          ...(params.startDate ? { startDate: params.startDate } : {}),
          ...(params.endDate ? { endDate: params.endDate } : {}),
          ...(params.days ? { days: params.days } : {}),
        },
        responseType: 'blob',
      }
    );

    const disposition = response.headers['content-disposition'];
    let filename = `queueless-analytics-${new Date().toISOString().slice(0, 10)}.csv`;
    if (typeof disposition === 'string') {
      const match = disposition.match(/filename="([^"]+)"/i);
      if (match?.[1]) {
        filename = match[1];
      }
    }

    const blobUrl = URL.createObjectURL(response.data);
    const link = document.createElement('a');
    link.href = blobUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(blobUrl);
  },
};
