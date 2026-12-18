# QueueLess 2.0

Intelligent real-time virtual queue management system combining atomic MongoDB concurrency control, authenticated Socket.IO live synchronization, QR-based walk-in joining, Scikit-learn waiting-time prediction, and multi-tenant Business Intelligence analytics.

---

## 1. Project Overview

QueueLess 2.0 eliminates physical waiting room congestion by allowing visitors to join queues via public directory or scannable QR codes, track live position and predicted waiting times on a digital ticket without page refreshes, and receive instant alerts when called to a service counter.

The platform cleanly separates concerns into three deployable services:
- **React + Vite SPA (`frontend/`)** — Responsive SaaS workspace for Public visitors, Customers, Staff, and Business Admins.
- **Node.js + Express + Socket.IO API (`backend/`)** — Authoritative transactional engine managing RBAC, atomic ticket allocation, room-scoped WebSockets, BI aggregations, and fault-tolerant ML orchestration.
- **Python FastAPI ML Service (`ml-service/`)** — Independent Scikit-learn waiting-time prediction microservice with anti-leakage preprocessing and baseline fallback tolerance.

---

## 2. Features

- **Public & QR Joining:** Business discovery, operating hours, opaque QR code URLs (`/q/:publicCode`), SVG + PNG QR downloads, printable posters, and QR rotation.
- **Customer Portal:** One-click queue join, real-time Digital Ticket (`WAITING -> CALLED -> SERVING -> SERVED`), live queue position, people ahead, ML/baseline wait estimate, ticket cancellation, and history.
- **Staff Operations Console:** Queue-wide wait estimate banner, atomic `Call Next`, single-`SERVING` enforcement, `Mark Served`, `Skip`, `No-Show`, queue pause/resume/close controls, and searchable waiting roster.
- **Admin Suite & Business Intelligence:** Business & multi-queue management, staff assignment, actual-vs-predicted calibration tracking, KPI dashboard (served, waiting, avg wait/service, utilization %, cancellation/no-show rates), Recharts traffic visualizations, peak-hour heatmap + honest forecast guardrails, explainable staff recommendations, and RFC-4180 CSV export.
- **Real-Time Sync & Network Diagnostics:** Authenticated Socket.IO rooms (`queue:<id>:customer` / `:staff`, `business:<id>`, `user:<id>`), application-level RTT latency pill, reconnect attempt counter, and automatic REST resynchronization.

---

## 3. Technology Stack

| Layer | Technologies |
| --- | --- |
| **Frontend** | React 19, TypeScript, Vite 6, Tailwind CSS v4, React Router v7, Axios, Socket.IO Client, Recharts, `qrcode`, Lucide Icons |
| **Backend** | Node.js, Express 4, TypeScript, Mongoose 8, Socket.IO 4, JWT (`HS256`) + rotating `HttpOnly` refresh cookies, Bcrypt, Zod, Helmet, `express-rate-limit` |
| **Database** | MongoDB Atlas (Replica Set with ACID multi-document transactions and partial unique indexes) |
| **ML Service** | Python 3.14, FastAPI, Uvicorn, Pandas, NumPy, Scikit-learn, Joblib |
| **Testing & Tooling** | Automated Node/Atlas integration harnesses (`tsx`), Vitest + React Testing Library + jsdom, Pytest + HTTPX |
| **Hosting Targets** | Vercel (Frontend), Render (Backend + ML Service), MongoDB Atlas (Database) |

---

## 4. System Architecture Diagram

![QueueLess 2.0 Architecture](./docs/architecture-diagram.svg)

```mermaid
flowchart LR
    C[React SPA - Vercel] -->|HTTPS REST + JWT| B[Express API + Socket.IO - Render]
    C <-->|WSS Authenticated Rooms| B
    B -->|ACID Transactions + Aggregation| D[(MongoDB Atlas Replica Set)]
    B -->|POST /predict-wait-time + 1.5s Timeout| M[FastAPI + Scikit-learn - Render]
    B -.->|Fallback on Timeout / Error| B
```

---

## 5. Folder Structure

```text
queueless/
├── frontend/                     # React + TypeScript + Vite SPA (Vercel)
│   ├── public/health.json        # Static frontend health check
│   ├── vercel.json               # SPA rewrites & security headers
│   └── src/
│       ├── components/           # Charts, diagnostics bar, layout, UI primitives
│       ├── context/              # AuthContext, SocketContext
│       ├── pages/                # Public, Auth, Customer, Staff, Admin views
│       ├── services/             # Axios client, API modules, Socket.IO client
│       └── test/                 # Vitest + React Testing Library suite
├── backend/                      # Express + Mongoose + Socket.IO API (Render)
│   ├── DATABASE.md               # Schema, ER & concurrency design
│   ├── REALTIME.md               # HTTP vs WebSocket, rooms & reconnection docs
│   ├── ML_INTEGRATION.md         # End-to-end ML request flow & fallback rules
│   └── src/
│       ├── config/               # Env, Atlas DB, Socket.IO & transaction helpers
│       ├── middleware/           # Auth, RBAC, ownership, rate limit, sanitizeInput, Zod
│       ├── models/               # 8 Mongoose schemas + indexes
│       ├── realtime/             # Socket auth, room authorization, emitter, handlers
│       ├── repositories/         # Data access & atomic MongoDB operations
│       ├── routes/ & controllers/# REST endpoints
│       ├── services/             # Business, Queue, Ticket, ML Client, BI Engine
│       └── scripts/              # Automated stage & security/load verification scripts
├── ml-service/                   # Independent FastAPI + Scikit-learn service (Render)
│   ├── MODEL_CARD.md             # Features, cleaning, EDA & evaluation report
│   ├── app/                      # FastAPI routes, Pydantic schemas, feature & registry logic
│   ├── training/                 # Synthetic data, cleaning, EDA, retrain adapter, pipeline
│   ├── artifacts/                # Saved metadata & EDA JSON (model .joblib gitignored)
│   └── tests/                    # Pytest training, reproducibility & API tests
├── docs/
│   ├── architecture-diagram.svg  # System architecture vector diagram
│   ├── DEPLOYMENT.md             # Vercel + Render + Atlas deployment runbook
│   └── media/README.md           # Production screenshots & demo capture guide
├── TESTING_REPORT.md             # Complete test matrix, benchmarks & security review
└── render.yaml                   # Render multi-service Blueprint
```

---

## 6. Database Design

Detailed schema definitions, partial unique indexes, and Replica Set transaction details live in [backend/DATABASE.md](./backend/DATABASE.md).

- **Collections (`8`):** `User`, `RefreshToken` (hashed rotating tokens with TTL expiration), `Business` (7-day operating hours), `BusinessStaff` (`assignedQueues` membership), `Queue` (atomic `currentTicketCounter`, opaque `publicCode`), `Ticket` (lifecycle timestamps + initial `predictedWaitSeconds`), `QueueEvent` (audit timeline), and `ServiceHistory` (`waitingDuration`, `serviceDuration`, and join-time `predictedWaitingDuration` for calibration).
- **Concurrency Invariants:**
  - Sequential ticket numbers allocated atomically via conditional `findOneAndUpdate({ _id, status: 'OPEN' }, { $inc: { currentTicketCounter: 1 } })` inside a Replica Set transaction.
  - Partial unique index `uniq_active_customer_ticket_per_queue` blocks duplicate active tickets (`WAITING | CALLED | SERVING`) while permitting rejoin after terminal states.
  - Partial unique index `uniq_single_serving_ticket_per_queue` guarantees at most one `SERVING` ticket per queue.

---

## 7. API Documentation

| Group | Key Endpoints | Auth / Access |
| --- | --- | --- |
| **Health** | `GET /api/health` | Public (`200` if DB up, `503` if disconnected) |
| **Auth** | `POST /api/auth/register`, `/login`, `/refresh`, `/logout`, `GET /me` | Public + Bearer JWT / `HttpOnly` cookie |
| **Businesses** | `GET /api/businesses`, `/mine`, `POST /api/businesses`, `PATCH /:id`, `PUT /:id/operating-hours`, Staff CRUD (`/:id/staff`) | Public list + `ADMIN` owner |
| **Queues & QR** | `GET /api/queues/active`, `/assigned`, `/public/:publicCode`, `GET /:queueId/qr`, `POST /:queueId/qr/rotate`, `GET /:queueId/wait-estimate`, `activate`/`pause`/`resume`/`close` | Public + assigned `STAFF` / `ADMIN` owner |
| **Tickets** | `POST /api/queues/:queueId/tickets`, `POST /public/:publicCode/join`, `GET /api/tickets/me`, `GET /:id`, `GET /api/queues/:queueId/tickets`, `POST /call-next`, `/serve`, `/complete`, `/skip`, `/no-show`, `/cancel` | Scoped `CUSTOMER`, assigned `STAFF`, or `ADMIN` owner |
| **Analytics & BI** | `GET /api/analytics/ml-status`, `GET /queues/:queueId/wait-accuracy`, `GET /businesses/:businessId/dashboard`, `GET /businesses/:businessId/export.csv` | `ADMIN` owner (plus `STAFF` for `/ml-status`) |
| **ML Microservice** | `GET /health`, `GET /model-info`, `POST /predict-wait-time` | `X-Internal-Api-Key` enforced when `ENVIRONMENT=production` |

---

## 8. Socket.IO Event Documentation

Full transport, room authorization, and reconnection specifications are in [backend/REALTIME.md](./backend/REALTIME.md).

- **Rooms:** `queue:<id>:customer` (PII-free updates), `queue:<id>:staff` (operational details for assigned `STAFF`/`ADMIN`), `business:<id>`, and `user:<id>`.
- **Client → Server:** `join_queue_room`, `leave_queue_room`, `request_queue_sync`, `ping` (application RTT diagnostic).
- **Server → Client:** `connection_status`, `queue_updated`, `ticket_created`, `ticket_called`, `ticket_serving`, `ticket_served`, `ticket_skipped`, `ticket_cancelled`.

---

## 9. ML Model Training Process

Full feature assumptions, EDA findings, leakage prevention, and retraining instructions live in [ml-service/MODEL_CARD.md](./ml-service/MODEL_CARD.md) and [backend/ML_INTEGRATION.md](./backend/ML_INTEGRATION.md).

- **Inputs (`7` non-PII features):** `people_ahead`, `hour_of_day`, `day_of_week`, `queue_category`, `active_staff_count`, `historical_avg_service_duration_min`, `recent_avg_waiting_duration_min`.
- **Pipeline:** `QueueFeatureEngineer` (cyclical sin/cos time + workload ratios) → `ColumnTransformer` (median imputation + scaling for numerics, one-hot encoding for `queue_category`) → `LinearRegression` baseline vs. `RandomForestRegressor` (`n_estimators=150`, `max_depth=16`, `min_samples_leaf=3`) fitted on a strict chronological 80/20 split (`4,800` train / `1,200` test).
- **Retraining Readiness:** `ml-service/training/retrain_adapter.py` transforms anonymized MongoDB `ServiceHistory` exports using strictly lagged `.shift(1)` rolling windows to prevent target leakage.

---

## 10. Model Evaluation Results

| Model | Train MAE | Train RMSE | Test MAE | Test RMSE | Test $R^2$ | Selected |
| --- | --- | --- | --- | --- | --- | --- |
| `LinearRegression` (Baseline) | `3.5402 min` | `5.8023 min` | `3.3917 min` | `5.2238 min` | `0.9437` | No |
| **`RandomForestRegressor`** | `1.5760 min` | `2.9483 min` | **`2.5983 min`** | **`4.1138 min`** | **`0.9651`** | **Yes** |

> [!NOTE]
> Evaluated on the deterministic `6,000`-row cleaned synthetic dataset (`model_version: 1.0.0-synthetic`). Synthetic metrics validate pipeline behavior only and **do not represent real-world production accuracy** until retrained on real operational `ServiceHistory` data.

---

## 11. Local Setup Instructions

**Prerequisites:** Node.js `20+`, Python `3.11+`, and a MongoDB Atlas Replica Set URI.

```powershell
# 1. Copy environment templates
Copy-Item backend\.env.example backend\.env
Copy-Item frontend\.env.example frontend\.env
Copy-Item ml-service\.env.example ml-service\.env

# 2. Install dependencies & train local ML artifact
npm --prefix backend install
npm --prefix frontend install

cd ml-service
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install --upgrade pip
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m training.train_pipeline
cd ..

# 3. Start all 3 services (in separate terminals)
npm run dev:backend   # http://localhost:5000
npm run dev:ml        # http://localhost:8000
npm run dev:frontend  # http://localhost:5173
```

---

## 12. Environment Variables

- **Frontend ([frontend/.env.example](./frontend/.env.example)):** `VITE_API_BASE_URL`, `VITE_SOCKET_URL`.
- **Backend ([backend/.env.example](./backend/.env.example)):** `NODE_ENV`, `PORT`, `MONGODB_URI`, `CORS_ORIGIN` (comma-separated origins), `PUBLIC_APP_URL`, `COOKIE_SAME_SITE` (`lax` locally, `none` for cross-origin HTTPS), `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` (both `>= 32` chars and distinct in production), `JWT_ACCESS_EXPIRES_IN`, `JWT_REFRESH_EXPIRES_IN`, `BCRYPT_SALT_ROUNDS`, `DEFAULT_FALLBACK_SERVICE_TIME_SEC`, `ROLLING_HISTORY_MIN_SAMPLES`, `ROLLING_HISTORY_WINDOW`, `ML_SERVICE_URL`, `ML_INTERNAL_API_KEY`, `ML_REQUEST_TIMEOUT_MS`, `ML_CACHE_TTL_MS`.
- **ML Service ([ml-service/.env.example](./ml-service/.env.example)):** `ENVIRONMENT`, `HOST`, `PORT`, `CORS_ORIGIN`, `ML_INTERNAL_API_KEY`.

---

## 13. Deployment Instructions

See [docs/DEPLOYMENT.md](./docs/DEPLOYMENT.md) for the complete runbook using [render.yaml](./render.yaml) (Backend + ML Service), [frontend/vercel.json](./frontend/vercel.json) (Frontend SPA), and MongoDB Atlas (Replica Set), along with the manual post-deploy verification checklist.

---

## 14. Testing Instructions

Detailed results, benchmarks, security hardening notes, and known limitations are documented in [TESTING_REPORT.md](./TESTING_REPORT.md).

```powershell
# Backend & Live Atlas / Socket.IO / ML / BI / Security Verification Suites
npm --prefix backend run verify:models
npm --prefix backend run verify:auth
npm --prefix backend run verify:business-queue
npm --prefix backend run verify:tickets
npm --prefix backend run verify:qr
npm --prefix backend run verify:realtime
npm --prefix backend run verify:ml
npm --prefix backend run verify:bi
npm --prefix backend run verify:stage12

# ML Service Pytest Suite
Push-Location ml-service; .\.venv\Scripts\python.exe -m pytest -v; Pop-Location

# Frontend Vitest Suite & Production Builds
npm --prefix frontend run test
npm --prefix backend run build
npm --prefix frontend run build
```

---

## Screenshots & Demo

Live screenshots and demo media should be captured from the deployed Vercel + Render URLs using the checklist in [docs/media/README.md](./docs/media/README.md).

---

## Screenshots & Demo

Live screenshots and demo media should be captured from the deployed Vercel + Render URLs using the checklist in [docs/media/README.md](./docs/media/README.md).
