import assert from 'node:assert/strict';
import { spawn, type ChildProcess } from 'node:child_process';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { MlClientService } from '../services/mlClient.service';

const findFreePort = async (): Promise<number> => {
  return new Promise((resolve, reject) => {
    const srv = http.createServer();
    srv.listen(0, '127.0.0.1', () => {
      const port = (srv.address() as AddressInfo).port;
      srv.close((err) => (err ? reject(err) : resolve(port)));
    });
  });
};

const waitForMlHealth = async (url: string, timeoutMs = 15000): Promise<void> => {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`${url}/health`);
      if (res.ok) {
        const body = (await res.json()) as { modelLoaded?: boolean };
        if (body.modelLoaded) {
          return;
        }
      }
    } catch {
      // keep polling until FastAPI binds
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Timed out waiting for Python ML service at ${url}`);
};

const runMlIntegrationVerification = async (): Promise<void> => {
  const mlClient = new MlClientService();
  const mlPort = await findFreePort();
  const mlBaseUrl = `http://127.0.0.1:${mlPort}`;

  const mlServiceDir = path.resolve(__dirname, '../../../ml-service');
  const pythonBin = path.join(mlServiceDir, '.venv', 'Scripts', 'python.exe');

  let mlProcess: ChildProcess | null = null;
  let faultServer: http.Server | null = null;

  try {
    mlProcess = spawn(
      pythonBin,
      ['-m', 'uvicorn', 'app.main:app', '--host', '127.0.0.1', '--port', String(mlPort)],
      {
        cwd: mlServiceDir,
        stdio: ['ignore', 'pipe', 'pipe'],
      }
    );

    await waitForMlHealth(mlBaseUrl);
    console.log(`[verify:ml] Python FastAPI ML service online at ${mlBaseUrl}`);

    // 1. Successful prediction against real Python ML service + status probe
    const status = await mlClient.getMlServiceStatus(mlBaseUrl, 2000);
    assert.equal(status.available, true);
    assert.equal(status.modelLoaded, true);
    assert.ok(status.modelVersion);

    const queueId = '670000000000000000000001';
    const baseFeatures = {
      people_ahead: 3,
      hour_of_day: 11,
      day_of_week: 2,
      queue_category: 'BANKING',
      active_staff_count: 2,
      historical_avg_service_duration_min: 7.5,
      recent_avg_waiting_duration_min: 14.0,
    };

    const res1 = await mlClient.predictWaitTimeWithFallback({
      queueId,
      request: baseFeatures,
      baselineSeconds: 3 * 450,
      baselineSource: 'FALLBACK_DEFAULT',
      baseUrl: mlBaseUrl,
      timeoutMs: 2500,
      cacheTtlMs: 10000,
    });

    assert.equal(res1.estimationSource, 'ML_MODEL');
    assert.equal(res1.isMlPrediction, true);
    assert.equal(res1.isEstimate, true);
    assert.equal(res1.cached, false);
    assert.equal(res1.fallbackReason, null);
    assert.ok(res1.predictedWaitMinutes > 0);
    assert.ok(res1.estimatedWaitSeconds > 0);
    assert.ok(res1.modelVersion);
    console.log(
      `[verify:ml] PASS (1): Successful ML prediction (${res1.predictedWaitMinutes} min, model ${res1.modelVersion}).`
    );

    // 5a. Brief caching works on identical repeated request, and invalidation updates on queue changes
    const resCached = await mlClient.predictWaitTimeWithFallback({
      queueId,
      request: baseFeatures,
      baselineSeconds: 3 * 450,
      baselineSource: 'FALLBACK_DEFAULT',
      baseUrl: mlBaseUrl,
      timeoutMs: 2500,
      cacheTtlMs: 10000,
    });
    assert.equal(resCached.cached, true);
    assert.equal(resCached.predictedWaitMinutes, res1.predictedWaitMinutes);

    mlClient.invalidateQueuePredictionCache(queueId);

    const heavierLoad = await mlClient.predictWaitTimeWithFallback({
      queueId,
      request: {
        ...baseFeatures,
        people_ahead: 15,
        active_staff_count: 1,
        recent_avg_waiting_duration_min: 55.0,
      },
      baselineSeconds: 15 * 450,
      baselineSource: 'ROLLING_AVERAGE',
      baseUrl: mlBaseUrl,
      timeoutMs: 2500,
      cacheTtlMs: 10000,
    });
    assert.equal(heavierLoad.estimationSource, 'ML_MODEL');
    assert.equal(heavierLoad.cached, false);
    assert.ok(
      heavierLoad.predictedWaitMinutes > res1.predictedWaitMinutes,
      `Expected heavier queue load (${heavierLoad.predictedWaitMinutes}m) > lighter (${res1.predictedWaitMinutes}m)`
    );
    console.log(
      `[verify:ml] PASS (5): Cache hit + invalidation + queue load increase (${res1.predictedWaitMinutes}m -> ${heavierLoad.predictedWaitMinutes}m).`
    );

    // Setup fault-injection HTTP server to verify timeout, invalid response & PII absence
    let mode: 'slow' | 'negative' | 'bad_type' | 'missing_fields' | 'http_500' | 'ok' = 'ok';
    let lastCapturedKeys: string[] = [];

    faultServer = http.createServer((req, res) => {
      const chunks: Buffer[] = [];
      req.on('data', (chunk: Buffer) => chunks.push(chunk));
      req.on('end', () => {
        try {
          const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8')) as Record<
            string,
            unknown
          >;
          lastCapturedKeys = Object.keys(parsed).sort();
        } catch {
          lastCapturedKeys = [];
        }

        if (mode === 'slow') {
          setTimeout(() => {
            if (!res.writableEnded) {
              res.writeHead(200, { 'Content-Type': 'application/json' });
              res.end(JSON.stringify({ predicted_wait_minutes: 10, model_version: 'slow' }));
            }
          }, 900);
          return;
        }
        if (mode === 'http_500') {
          res.writeHead(500, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ detail: 'internal error' }));
          return;
        }
        if (mode === 'negative') {
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(
            JSON.stringify({
              predicted_wait_minutes: -5,
              model_version: '1.0',
              metadata: {
                model_type: 'rf',
                dataset_source: 's',
                normalized_category: 'BANKING',
                unknown_category_fallback: false,
                imputed_fields: [],
              },
            })
          );
          return;
        }
        if (mode === 'bad_type') {
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ predicted_wait_minutes: 'nan-string', model_version: '1.0' }));
          return;
        }
        if (mode === 'missing_fields') {
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ predicted_wait_minutes: 12.5 }));
          return;
        }
      });
    });

    await new Promise<void>((resolve) => faultServer!.listen(0, '127.0.0.1', resolve));
    const faultPort = (faultServer.address() as AddressInfo).port;
    const faultUrl = `http://127.0.0.1:${faultPort}`;

    // 2. ML service timeout -> fast baseline fallback + PII-free check
    mode = 'slow';
    const taintedInput = {
      ...baseFeatures,
      customerName: 'SHOULD_NEVER_BE_SENT',
      customerEmail: 'private@example.com',
      customerId: 'user-123',
    };
    const timeoutRes = await mlClient.predictWaitTimeWithFallback({
      queueId,
      request: taintedInput as unknown as typeof baseFeatures,
      baselineSeconds: 720,
      baselineSource: 'ROLLING_AVERAGE',
      baseUrl: faultUrl,
      timeoutMs: 200,
      bypassCache: true,
    });
    assert.equal(timeoutRes.isMlPrediction, false);
    assert.equal(timeoutRes.estimationSource, 'ROLLING_AVERAGE');
    assert.equal(timeoutRes.estimatedWaitSeconds, 720);
    assert.equal(timeoutRes.fallbackReason, 'TIMEOUT');
    assert.deepEqual(lastCapturedKeys, [
      'active_staff_count',
      'day_of_week',
      'historical_avg_service_duration_min',
      'hour_of_day',
      'people_ahead',
      'queue_category',
      'recent_avg_waiting_duration_min',
    ]);
    console.log('[verify:ml] PASS (2): ML timeout fallback & strict zero-PII serialization verified.');

    // 3. Invalid ML responses & HTTP 500 -> baseline fallback
    for (const badMode of ['negative', 'bad_type', 'missing_fields', 'http_500'] as const) {
      mode = badMode;
      const fallbackRes = await mlClient.predictWaitTimeWithFallback({
        queueId,
        request: baseFeatures,
        baselineSeconds: 600,
        baselineSource: 'FALLBACK_DEFAULT',
        baseUrl: faultUrl,
        timeoutMs: 1000,
        bypassCache: true,
      });
      assert.equal(fallbackRes.isMlPrediction, false);
      assert.equal(fallbackRes.estimationSource, 'FALLBACK_DEFAULT');
      assert.equal(fallbackRes.estimatedWaitSeconds, 600);
      assert.equal(
        fallbackRes.fallbackReason,
        badMode === 'http_500' ? 'HTTP_ERROR' : 'INVALID_RESPONSE'
      );
    }
    console.log('[verify:ml] PASS (3): Invalid ML payloads & HTTP 500 safely rejected with baseline fallback.');

    // 4. Unavailable ML endpoint (closed port) -> baseline fallback
    const closedPort = await findFreePort();
    const downRes = await mlClient.predictWaitTimeWithFallback({
      queueId,
      request: baseFeatures,
      baselineSeconds: 900,
      baselineSource: 'ROLLING_AVERAGE',
      baseUrl: `http://127.0.0.1:${closedPort}`,
      timeoutMs: 1000,
      bypassCache: true,
    });
    assert.equal(downRes.isMlPrediction, false);
    assert.equal(downRes.estimationSource, 'ROLLING_AVERAGE');
    assert.equal(downRes.estimatedWaitSeconds, 900);
    assert.equal(downRes.fallbackReason, 'UNAVAILABLE');
    console.log('[verify:ml] PASS (4): Unavailable ML endpoint safely fell back to ROLLING_AVERAGE.');
  } finally {
    if (faultServer) {
      await new Promise<void>((resolve) => faultServer!.close(() => resolve()));
    }
    if (mlProcess && !mlProcess.killed) {
      mlProcess.kill('SIGTERM');
    }
  }
};

runMlIntegrationVerification()
  .then(() => {
    console.log('[verify:ml] All Stage 10 ML integration tests passed.');
    process.exit(0);
  })
  .catch((err) => {
    console.error('[verify:ml] Verification failed:', err);
    process.exit(1);
  });
