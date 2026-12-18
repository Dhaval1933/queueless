import { Request, Response } from 'express';
import { AppError } from '../middleware/errorHandler';
import { analyticsService, type BusinessBiQueryOptions } from '../services/analytics.service';
import { sendSuccess } from '../utils/apiResponse';
import { asyncHandler } from '../utils/asyncHandler';

const getSingleParam = (value: string | string[] | undefined): string =>
  Array.isArray(value) ? value[0] : (value ?? '');

function parseBiQueryOptions(query: Request['query']): BusinessBiQueryOptions {
  const queueId =
    typeof query.queueId === 'string' && query.queueId.trim() ? query.queueId.trim() : undefined;
  const rawDays = typeof query.days === 'string' ? Number.parseInt(query.days, 10) : undefined;
  const days = rawDays && !Number.isNaN(rawDays) ? rawDays : undefined;

  let startDate: Date | undefined;
  let endDate: Date | undefined;

  if (typeof query.startDate === 'string' && query.startDate.trim()) {
    const parsed = new Date(query.startDate.trim());
    if (Number.isNaN(parsed.getTime())) {
      throw new AppError('Invalid startDate parameter', 400, 'VALIDATION_ERROR');
    }
    startDate = parsed;
  }

  if (typeof query.endDate === 'string' && query.endDate.trim()) {
    const raw = query.endDate.trim();
    const parsed = new Date(raw);
    if (Number.isNaN(parsed.getTime())) {
      throw new AppError('Invalid endDate parameter', 400, 'VALIDATION_ERROR');
    }
    // Make YYYY-MM-DD endDate inclusive through end of UTC day
    if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
      parsed.setUTCHours(23, 59, 59, 999);
    }
    endDate = parsed;
  }

  return { queueId, startDate, endDate, days };
}

export const getMlStatus = asyncHandler(async (_req: Request, res: Response): Promise<void> => {
  const status = await analyticsService.getMlStatus();
  sendSuccess(res, status);
});

export const getQueueWaitAccuracy = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const queueId = getSingleParam(req.params.queueId);
    const rawDays = typeof req.query.days === 'string' ? Number.parseInt(req.query.days, 10) : 30;
    const days = Number.isNaN(rawDays) ? 30 : rawDays;
    const report = await analyticsService.getQueueWaitAccuracy(queueId, days);
    sendSuccess(res, report);
  }
);

export const getBusinessAnalyticsDashboard = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const businessId = getSingleParam(req.params.businessId);
    const options = parseBiQueryOptions(req.query);
    const dashboard = await analyticsService.getBusinessAnalyticsDashboard(businessId, options);
    sendSuccess(res, dashboard);
  }
);

export const exportBusinessAnalyticsCsv = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const businessId = getSingleParam(req.params.businessId);
    const options = parseBiQueryOptions(req.query);
    const { filename, csv } = await analyticsService.exportBusinessAnalyticsCsv(
      businessId,
      options
    );
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.status(200).send(csv);
  }
);
