# QueueLess 2.0 — Production Deployment Guide

This guide explains how to deploy **QueueLess 2.0** across **MongoDB Atlas** (database), **Render** (Express + Socket.IO backend and FastAPI ML microservice), and **Vercel** (React SPA frontend).

---

## 1. MongoDB Atlas Setup (Replica Set Required)

QueueLess uses multi-document ACID transactions for atomic ticket creation (`currentTicketCounter` `$inc` + `Ticket` + `QueueEvent`) and completion (`Ticket` + `ServiceHistory` + `QueueEvent`), which **require a MongoDB Replica Set**.

1. Create an Atlas cluster (`M0` or higher — all Atlas clusters run as a Replica Set by default).
2. Under **Database Access**, create a dedicated database user (`readWrite` on the `queueless` database).
3. Under **Network Access**:
   - Copy the **Outbound IP Addresses** of both Render web services (`queueless-backend`), OR for free-tier Render services with dynamic egress IPs, configure Atlas Network Access accordingly before enabling production traffic.
4. Copy the SRV connection string (`mongodb+srv://<user>:<password>@<cluster>/queueless?retryWrites=true&w=majority`).

---

## 2. Render Deployment (`render.yaml` Blueprint)

Root [render.yaml](../render.yaml) declares both Render web services:

1. In Render Dashboard, choose **New + → Blueprint** and connect your GitHub repository (`Dhaval1933/queueless`).
2. Render creates:
   - **`queueless-ml-service`** (`ml-service/`): builds Python dependencies, runs `python -m training.train_pipeline` to generate `artifacts/wait_time_model.joblib`, starts Uvicorn on `$PORT`, and monitors `GET /health`.
   - **`queueless-backend`** (`backend/`): runs `npm ci && npm run build`, starts `node dist/server.js`, and monitors `GET /api/health`.
3. Fill in the prompted `sync: false` secrets in Render:
   - `MONGODB_URI`: MongoDB Atlas SRV connection string.
   - `JWT_ACCESS_SECRET` & `JWT_REFRESH_SECRET`: **two distinct** cryptographically random secrets (`>= 32` characters each).
   - `ML_INTERNAL_API_KEY`: shared strong random string set identically on **both** `queueless-backend` and `queueless-ml-service`.
   - `CORS_ORIGIN` & `PUBLIC_APP_URL` (on `queueless-backend`): your production Vercel domain, e.g. `https://queueless.vercel.app` (supports comma-separated origins for custom domains).
   - `CORS_ORIGIN` (on `queueless-ml-service`): your Render backend URL, e.g. `https://queueless-backend.onrender.com`.
4. Confirm `COOKIE_SAME_SITE=none` is kept on `queueless-backend` so `HttpOnly` refresh cookies work securely across HTTPS Vercel ↔ Render origins.

---

## 3. Vercel Deployment (`frontend/`)

1. In Vercel Dashboard, import `Dhaval1933/queueless`.
2. Set **Root Directory** to `frontend` (Vercel automatically picks up [frontend/vercel.json](../frontend/vercel.json) SPA rewrites and security headers).
3. Configure Environment Variables in Vercel:
   - `VITE_API_BASE_URL=https://<your-render-backend>.onrender.com/api`
   - `VITE_SOCKET_URL=https://<your-render-backend>.onrender.com`
4. Deploy and copy your assigned `https://...vercel.app` domain back into `CORS_ORIGIN` and `PUBLIC_APP_URL` on Render `queueless-backend` (then trigger a backend redeploy/restart so CORS & QR codes use the final URL).

---

## 4. Post-Deploy Production Verification Checklist

Once live URLs are provisioned, verify the following manually against production endpoints:

1. **Service Health Checks:**
   - Frontend: `GET https://<vercel-domain>/health.json` → `200 { "status": "ok" }`
   - Backend + Atlas: `GET https://<backend-domain>/api/health` → `200 { "status": "ok", "database": { "connected": true, "replicaSet": true } }`
   - ML Service: `GET https://<ml-domain>/health` → `200 { "status": "ok", "modelLoaded": true }`
2. **Auth & Cross-Origin Cookie Flow:** Register/sign in via Vercel frontend, reload page (`F5`), and verify `/api/auth/refresh` silently restores session over HTTPS.
3. **Real-Time Socket.IO Flow:** Open Customer Digital Ticket and Staff Operations Console in separate windows; confirm Network Diagnostics reports `Live` + `WEBSOCKET`, call next ticket from Staff, and verify instant live update on Customer without refresh.
4. **QR Code Joining & ML Predictions:** Download/scan a Queue QR code from `/admin/queues` on mobile, verify the generated URL resolves to `https://<vercel-domain>/q/ql_...`, join the queue, and confirm an `ML Estimate` badge renders cleanly.
5. **Admin BI & CSV Export:** Mark a ticket `SERVED`, open `/admin/analytics`, inspect Actual vs. Predicted metrics, and confirm CSV export downloads cleanly.
