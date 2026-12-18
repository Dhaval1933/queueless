import { z } from 'zod';
import { env } from '../config/env';

export type BaselineEstimationSource = 'ROLLING_AVERAGE' | 'FALLBACK_DEFAULT';
export type MlEstimationSource = 'ML_MODEL' | BaselineEstimationSource;

export type MlFallbackReason =
  | 'TIMEOUT'
  | 'INVALID_RESPONSE'
  | 'HTTP_ERROR'
  | 'UNAVAILABLE'
  | 'ZERO_AHEAD'
  | null;

export interface MlPredictionRequest {
  people_ahead: number;
  hour_of_day: number;
  day_of_week: number;
  queue_category: string;
  active_staff_count: number;
  historical_avg_service_duration_min: number | null;
  recent_avg_waiting_duration_min: number | null;
}

const mlMetadataSchema = z.object({
  model_type: z.string().min(1),
  dataset_source: z.string().min(1),
  normalized_category: z.string().min(1),
  unknown_category_fallback: z.boolean(),
  imputed_fields: z.array(z.string()),
  test_mae_minutes: z.number().finite().nullable().optional(),
  test_rmse_minutes: z.number().finite().nullable().optional(),
  inference_time_ms: z.number().finite().nonnegative().optional(),
  predicted_at: z.string().optional(),
  disclaimer: z.string().optional(),
});

export const mlPredictionResponseSchema = z.object({
  predicted_wait_minutes: z.number().finite().min(0).max(600),
  model_version: z.string().min(1),
  metadata: mlMetadataSchema,
});

const mlModelInfoSchema = z.object({
  model_loaded: z.boolean(),
  model_version: z.string().min(1),
  selected_model: z.string().min(1),
  dataset_source: z.string().min(1),
  selected_test_metrics: z
    .object({
      mae_minutes: z.number().finite().optional(),
      rmse_minutes: z.number().finite().optional(),
      r2: z.number().finite().optional(),
    })
    .optional(),
  disclaimer: z.string().optional(),
});

export interface WaitPredictionResult {
  estimatedWaitSeconds: number;
  predictedWaitMinutes: number;
  estimationSource: MlEstimationSource;
  isMlPrediction: boolean;
  isEstimate: true;
  cached: boolean;
  modelVersion: string | null;
  modelType: string | null;
  datasetSource: string | null;
  fallbackReason: MlFallbackReason;
  disclaimer: string;
}

export interface PredictOptions {
  queueId: string;
  request: MlPredictionRequest;
  baselineSeconds: number;
  baselineSource: BaselineEstimationSource;
  baseUrl?: string;
  timeoutMs?: number;
  cacheTtlMs?: number;
  bypassCache?: boolean;
}

export interface MlServiceStatus {
  available: boolean;
  modelLoaded: boolean;
  modelVersion: string | null;
  selectedModel: string | null;
  datasetSource: string | null;
  testMaeMinutes: number | null;
  testRmseMinutes: number | null;
  disclaimer: string | null;
  reason?: string;
}

interface CacheEntry {
  queueId: string;
  expiresAt: number;
  value: Omit<WaitPredictionResult, 'cached'>;
}

const DEFAULT_ESTIMATE_DISCLAIMER =
  'Estimate only — predicted waiting times are statistical forecasts and may vary based on live service complexity.';

const MAX_CACHE_ENTRIES = 500;

/**
 * Strips any accidental extra properties so only non-PII queue features ever leave Node.js.
 */
export function sanitizeMlPayload(input: MlPredictionRequest): MlPredictionRequest {
  return {
    people_ahead: Math.max(0, Math.min(500, Math.round(input.people_ahead))),
    hour_of_day: Math.max(0, Math.min(23, Math.round(input.hour_of_day))),
    day_of_week: Math.max(0, Math.min(6, Math.round(input.day_of_week))),
    queue_category: String(input.queue_category || 'GENERAL')
      .trim()
      .toUpperCase()
      .slice(0, 64),
    active_staff_count: Math.max(1, Math.min(100, Math.round(input.active_staff_count))),
    historical_avg_service_duration_min:
      input.historical_avg_service_duration_min !== null &&
      Number.isFinite(input.historical_avg_service_duration_min) &&
      input.historical_avg_service_duration_min > 0
        ? Number(input.historical_avg_service_duration_min.toFixed(2))
        : null,
    recent_avg_waiting_duration_min:
      input.recent_avg_waiting_duration_min !== null &&
      Number.isFinite(input.recent_avg_waiting_duration_min) &&
      input.recent_avg_waiting_duration_min >= 0
        ? Number(input.recent_avg_waiting_duration_min.toFixed(2))
        : null,
  };
}

export class MlClientService {
  private readonly cache = new Map<string, CacheEntry>();

  private buildCacheKey(queueId: string, payload: MlPredictionRequest): string {
    return [
      queueId,
      payload.people_ahead,
      payload.active_staff_count,
      payload.hour_of_day,
      payload.day_of_week,
      payload.queue_category,
      payload.historical_avg_service_duration_min ?? 'null',
      payload.recent_avg_waiting_duration_min ?? 'null',
    ].join('|');
  }

  private setCache(
    key: string,
    queueId: string,
    ttlMs: number,
    value: Omit<WaitPredictionResult, 'cached'>
  ): void {
    if (ttlMs <= 0) return;
    if (this.cache.size >= MAX_CACHE_ENTRIES) {
      const oldestKey = this.cache.keys().next().value;
      if (oldestKey) {
        this.cache.delete(oldestKey);
      }
    }
    this.cache.set(key, {
      queueId,
      expiresAt: Date.now() + ttlMs,
      value,
    });
  }

  invalidateQueuePredictionCache(queueId: string): void {
    if (!queueId) return;
    for (const [key, entry] of this.cache.entries()) {
      if (entry.queueId === queueId) {
        this.cache.delete(key);
      }
    }
  }

  clearAllPredictionCache(): void {
    this.cache.clear();
  }

  private buildFallbackResult(
    baselineSeconds: number,
    baselineSource: BaselineEstimationSource,
    fallbackReason: MlFallbackReason
  ): WaitPredictionResult {
    const safeSeconds = Math.max(0, Math.round(baselineSeconds));
    return {
      estimatedWaitSeconds: safeSeconds,
      predictedWaitMinutes: Number((safeSeconds / 60).toFixed(2)),
      estimationSource: baselineSource,
      isMlPrediction: false,
      isEstimate: true,
      cached: false,
      modelVersion: null,
      modelType: null,
      datasetSource: null,
      fallbackReason,
      disclaimer: DEFAULT_ESTIMATE_DISCLAIMER,
    };
  }

  async predictWaitTimeWithFallback(options: PredictOptions): Promise<WaitPredictionResult> {
    const {
      queueId,
      baselineSeconds,
      baselineSource,
      baseUrl = env.mlServiceUrl,
      timeoutMs = env.mlRequestTimeoutMs,
      cacheTtlMs = env.mlCacheTtlMs,
      bypassCache = false,
    } = options;

    const cleanPayload = sanitizeMlPayload(options.request);

    if (cleanPayload.people_ahead === 0) {
      return this.buildFallbackResult(0, baselineSource, 'ZERO_AHEAD');
    }

    const cacheKey = this.buildCacheKey(queueId, cleanPayload);
    if (!bypassCache && cacheTtlMs > 0) {
      const cached = this.cache.get(cacheKey);
      if (cached && cached.expiresAt > Date.now()) {
        return { ...cached.value, cached: true };
      }
      if (cached) {
        this.cache.delete(cacheKey);
      }
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const endpoint = `${baseUrl.replace(/\/+$/, '')}/predict-wait-time`;
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (env.mlInternalApiKey) {
        headers['X-Internal-Api-Key'] = env.mlInternalApiKey;
      }

      const response = await fetch(endpoint, {
        method: 'POST',
        headers,
        body: JSON.stringify(cleanPayload),
        signal: controller.signal,
      });

      if (!response.ok) {
        return this.buildFallbackResult(baselineSeconds, baselineSource, 'HTTP_ERROR');
      }

      let rawJson: unknown;
      try {
        rawJson = await response.json();
      } catch {
        return this.buildFallbackResult(baselineSeconds, baselineSource, 'INVALID_RESPONSE');
      }

      const parsed = mlPredictionResponseSchema.safeParse(rawJson);
      if (!parsed.success) {
        return this.buildFallbackResult(baselineSeconds, baselineSource, 'INVALID_RESPONSE');
      }

      const predictedMin = Number(parsed.data.predicted_wait_minutes.toFixed(2));
      const estimatedSeconds = Math.max(0, Math.round(predictedMin * 60));

      const resultWithoutCacheFlag: Omit<WaitPredictionResult, 'cached'> = {
        estimatedWaitSeconds: estimatedSeconds,
        predictedWaitMinutes: predictedMin,
        estimationSource: 'ML_MODEL',
        isMlPrediction: true,
        isEstimate: true,
        modelVersion: parsed.data.model_version,
        modelType: parsed.data.metadata.model_type,
        datasetSource: parsed.data.metadata.dataset_source,
        fallbackReason: null,
        disclaimer: parsed.data.metadata.disclaimer || DEFAULT_ESTIMATE_DISCLAIMER,
      };

      if (!bypassCache && cacheTtlMs > 0) {
        this.setCache(cacheKey, queueId, cacheTtlMs, resultWithoutCacheFlag);
      }

      return { ...resultWithoutCacheFlag, cached: false };
    } catch (err) {
      const isAbort =
        err instanceof Error && (err.name === 'AbortError' || err.message.includes('aborted'));
      return this.buildFallbackResult(
        baselineSeconds,
        baselineSource,
        isAbort ? 'TIMEOUT' : 'UNAVAILABLE'
      );
    } finally {
      clearTimeout(timer);
    }
  }

  async getMlServiceStatus(
    baseUrl = env.mlServiceUrl,
    timeoutMs = env.mlRequestTimeoutMs
  ): Promise<MlServiceStatus> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const headers: Record<string, string> = {};
      if (env.mlInternalApiKey) {
        headers['X-Internal-Api-Key'] = env.mlInternalApiKey;
      }

      const response = await fetch(`${baseUrl.replace(/\/+$/, '')}/model-info`, {
        method: 'GET',
        headers,
        signal: controller.signal,
      });

      if (!response.ok) {
        return {
          available: false,
          modelLoaded: false,
          modelVersion: null,
          selectedModel: null,
          datasetSource: null,
          testMaeMinutes: null,
          testRmseMinutes: null,
          disclaimer: null,
          reason: `HTTP_${response.status}`,
        };
      }

      const raw = await response.json();
      const parsed = mlModelInfoSchema.safeParse(raw);
      if (!parsed.success) {
        return {
          available: false,
          modelLoaded: false,
          modelVersion: null,
          selectedModel: null,
          datasetSource: null,
          testMaeMinutes: null,
          testRmseMinutes: null,
          disclaimer: null,
          reason: 'INVALID_RESPONSE',
        };
      }

      return {
        available: true,
        modelLoaded: parsed.data.model_loaded,
        modelVersion: parsed.data.model_version,
        selectedModel: parsed.data.selected_model,
        datasetSource: parsed.data.dataset_source,
        testMaeMinutes: parsed.data.selected_test_metrics?.mae_minutes ?? null,
        testRmseMinutes: parsed.data.selected_test_metrics?.rmse_minutes ?? null,
        disclaimer: parsed.data.disclaimer ?? DEFAULT_ESTIMATE_DISCLAIMER,
      };
    } catch (err) {
      const isAbort =
        err instanceof Error && (err.name === 'AbortError' || err.message.includes('aborted'));
      return {
        available: false,
        modelLoaded: false,
        modelVersion: null,
        selectedModel: null,
        datasetSource: null,
        testMaeMinutes: null,
        testRmseMinutes: null,
        disclaimer: null,
        reason: isAbort ? 'TIMEOUT' : 'UNAVAILABLE',
      };
    } finally {
      clearTimeout(timer);
    }
  }
}

export const mlClientService = new MlClientService();
