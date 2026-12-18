# QueueLess 2.0

Intelligent real-time virtual queue management system.

## Monorepo Structure

```text
queueless/
├── frontend/     # React + TypeScript + Vite + Tailwind CSS + Socket.IO client
├── backend/      # Node.js + Express + TypeScript + Mongoose + Socket.IO
├── ml-service/   # Python + FastAPI + Uvicorn + Pandas + NumPy + Scikit-learn
├── package.json  # Root convenience scripts
└── README.md
```

## Prerequisites

- **Node.js** 20+ and **npm** 10+
- **Python** 3.11+ (with `venv` / `pip`)
- **MongoDB** (MongoDB Atlas URI or local MongoDB instance)

## Environment Setup

Copy each `.env.example` to `.env` and fill in your values (never commit `.env` files):

```powershell
Copy-Item backend\.env.example backend\.env
Copy-Item frontend\.env.example frontend\.env
Copy-Item ml-service\.env.example ml-service\.env
```

Update `backend/.env` with your `MONGODB_URI`, strong random `JWT_ACCESS_SECRET` / `JWT_REFRESH_SECRET`, and a shared `ML_INTERNAL_API_KEY` matching `ml-service/.env`.

## Installation

### 1. Backend
```powershell
cd backend
npm install
```

### 2. Frontend
```powershell
cd frontend
npm install
```

### 3. ML Service
```powershell
cd ml-service
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install --upgrade pip
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
```

## Running Locally

Run each service in a separate terminal from the repository root:

```powershell
# Terminal 1 - Backend API & Socket.IO (http://localhost:5000)
npm run dev:backend

# Terminal 2 - ML Service (http://localhost:8000)
npm run dev:ml

# Terminal 3 - Frontend Dev Server (http://localhost:5173)
npm run dev:frontend
```

Or run directly inside each service folder:
- **Backend:** `cd backend; npm run dev`
- **ML Service:** `cd ml-service; .\.venv\Scripts\python.exe -m uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload`
- **Frontend:** `cd frontend; npm run dev`

## Health Check Endpoints

- **Frontend:** `http://localhost:5173`
- **Backend:** `GET http://localhost:5000/api/health`
- **ML Service:** `GET http://localhost:8000/health`

## Database Architecture

See [backend/DATABASE.md](./backend/DATABASE.md) for the Mongoose schemas, ER diagram, partial unique active-ticket index, atomic counter strategy, and MongoDB Replica Set transaction requirements.

Verify models and database invariants directly against your configured MongoDB URI:

```powershell
npm --prefix backend run verify:models
```

## Real-Time Architecture (Socket.IO)

See [backend/REALTIME.md](./backend/REALTIME.md) for HTTP vs WebSocket comparisons, TCP persistent connections, room authorization & PII isolation rules, latency diagnostics, and reconnect resynchronization.

Verify authenticated multi-session Socket.IO rooms, broadcasts, PII isolation, ping diagnostics, and reconnect resync:

```powershell
npm --prefix backend run verify:realtime
```

## ML Service Integration

See [backend/ML_INTEGRATION.md](./backend/ML_INTEGRATION.md) and [ml-service/MODEL_CARD.md](./ml-service/MODEL_CARD.md) for the React -> Node.js -> FastAPI request flow, strict PII isolation, timeout & fallback rules, and actual-vs-predicted evaluation tracking.

Verify live Python ML integration, timeout handling, invalid-response fallback, unavailability fallback, and cache invalidation on queue changes:

```powershell
npm --prefix backend run verify:ml
```

## Testing, Security & Performance Report

See [TESTING_REPORT.md](./TESTING_REPORT.md) for the complete Stage 12 verification matrix across Backend (`verify:models`, `verify:auth`, `verify:business-queue`, `verify:tickets`, `verify:qr`, `verify:realtime`, `verify:ml`, `verify:bi`, `verify:stage12`), ML (`pytest`), and Frontend (`vitest` + Vite production build).
