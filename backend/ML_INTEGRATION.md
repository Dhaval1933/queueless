# QueueLess 2.0 — End-to-End ML Integration Request Flow

This document traces how QueueLess 2.0 integrates the FastAPI / Scikit-learn waiting-time microservice into Customer, Staff, and Admin workflows while keeping core ticket transactions atomic, PII-free, and resilient to ML service failures.

---

## 1. Complete Request Flow (React -> Node.js -> Python -> Back)

```mermaid
sequenceDiagram
    participant React as React Client (Customer / Staff / Admin)
    participant Node as Node.js Express Backend
    participant Mongo as MongoDB Atlas (Replica Set)
    participant Cache as Node Short-TTL Cache
    participant Python as Python FastAPI ML Service

    React->>Node: POST /api/queues/:queueId/tickets (or GET ticket / estimate / analytics)
    Node->>Mongo: Atomic transaction (ticket creation / status transition)
    Mongo-->>Node: Committed Ticket + Queue + ServiceHistory (real waits)
    Node->>Cache: Invalidate cache entries for queueId on any mutation

    Node->>Node: Strip all PII & compute operational features + baseline fallback
    Node->>Cache: Lookup (queueId, people_ahead, staff_count, hour, day, avgs)
    alt Cache Hit (<= 10s TTL)
        Cache-->>Node: Return cached ML prediction
    else Cache Miss & people_ahead > 0
        Node->>Python: POST /predict-wait-time (AbortController 1500ms timeout, 7 non-PII keys)
        alt Valid HTTP 200 & Zod schema pass
            Python-->>Node: { predicted_wait_minutes, model_version, metadata }
            Node->>Cache: Store validated prediction briefly
        else Timeout / HTTP Error / Schema Rejection / Unavailable
            Node->>Node: Fall back safely to baseline (ROLLING_AVERAGE or FALLBACK_DEFAULT)
        end
    end

    Node-->>React: 200/201 DTO with estimatedWaitSeconds, estimationSource, isEstimate: true
    Note over Node,Mongo: On joinQueue, best-effort async write saves predictedWaitSeconds snapshot.<br/>On markServed, real waitingDuration + predictedWaitingDuration write to ServiceHistory.
```

---

## 2. Step-by-Step Lifecycle Walkthrough

1. **Client Action (`frontend/`)**:
   - Customers open [DigitalTicketPage.tsx](../frontend/src/pages/customer/DigitalTicketPage.tsx) or [CustomerDashboardPage.tsx](../frontend/src/pages/customer/CustomerDashboardPage.tsx).
   - Staff open [StaffQueueManagementPage.tsx](../frontend/src/pages/staff/StaffQueueManagementPage.tsx) or [StaffDashboardPage.tsx](../frontend/src/pages/staff/StaffDashboardPage.tsx) (`GET /api/queues/:queueId/wait-estimate` or `/tickets`).
   - Admins inspect calibration on [AnalyticsDashboardPage.tsx](../frontend/src/pages/admin/AnalyticsDashboardPage.tsx) (`GET /api/analytics/queues/:queueId/wait-accuracy`).

2. **Core Mutation Never Blocks (`ticket.service.ts`, `queue.service.ts`)**:
   - Ticket creation (`joinQueue`), transitions (`callNextTicket`, `startServing`, `markServed`, `skipTicket`, `markNoShow`, `cancelTicket`), and queue status updates commit in MongoDB **before** calling ML prediction or Socket.IO broadcasts.
   - A slow or offline ML service can never stall or roll back a MongoDB transaction.

3. **PII-Free Feature Assembly (`waitTime.service.ts`, `mlClient.service.ts`)**:
   - Node computes strictly operational queue inputs:
     - `people_ahead` (active `WAITING` + `CALLED`/`SERVING` tickets ahead)
     - `hour_of_day` (`0..23`) and `day_of_week` (converted to Python Monday=`0`..Sunday=`6`)
     - `queue_category` (`inferQueueCategory` from queue/business domain keywords)
     - `active_staff_count` (count of `BusinessStaff` assigned to the queue, `>= 1`)
     - `historical_avg_service_duration_min` (rolling real `ServiceHistory` service duration mean or queue default)
     - `recent_avg_waiting_duration_min` (mean actual wait over the last 5 real `ServiceHistory` records, or `null` on cold start — never synthetic data)
   - `sanitizeMlPayload()` constructs a new plain object with ONLY those 7 keys. No customer name, email, phone, or ID ever reaches Python.

4. **Timeout, Validation, Brief Caching & Safe Fallback (`mlClient.service.ts`)**:
   - **`AbortController` timeout:** `ML_REQUEST_TIMEOUT_MS` (default `1500 ms`).
   - **Schema Validation:** `mlPredictionResponseSchema` (Zod) validates finite `predicted_wait_minutes` (`0..600`), non-empty `model_version`, and structured `metadata`. Invalid or negative numbers trigger fallback.
   - **Brief Caching & Immediate Invalidation:** Valid ML outputs cache for `ML_CACHE_TTL_MS` (default `10,000 ms`) keyed by queue operational state, and `invalidateQueuePredictionCache(queueId)` clears that queue's cache immediately on every ticket or queue mutation.
   - **Fallback Tiers:** On timeout (`TIMEOUT`), network refusal (`UNAVAILABLE`), HTTP error (`HTTP_ERROR`), or invalid schema (`INVALID_RESPONSE`), Node returns the deterministic baseline (`ROLLING_AVERAGE` or `FALLBACK_DEFAULT`).

5. **Actual vs. Predicted Recording (`ServiceHistory` & Admin Analytics)**:
   - On `joinQueue`, the initial estimated wait, `estimationSource`, and `predictionModelVersion` are stored non-blockingly on the `Ticket` document.
   - On `markServed`, `ServiceHistory` persists real `waitingDuration`, real `serviceDuration`, and `predictedWaitingDuration` so [analytics.service.ts](./src/services/analytics.service.ts) calculates true operational MAE/RMSE and provides clean historical data for future ML retraining via `ml-service/training/retrain_adapter.py`.
