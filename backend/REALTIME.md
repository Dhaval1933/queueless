# QueueLess 2.0 — Real-Time Architecture & Socket.IO Specification

This document explains how QueueLess 2.0 delivers sub-second queue synchronization, strict room authorization, PII isolation, latency diagnostics, and reconnect resynchronization across customer and staff clients.

---

## 1. HTTP vs WebSocket

| Dimension | HTTP / REST (`Axios` -> `Express`) | WebSocket / Socket.IO (`socket.io-client` -> `socket.io`) |
| --- | --- | --- |
| **Communication Model** | Unidirectional request/response initiated by the client | Full-duplex, bidirectional push + request/ack |
| **Connection Lifecycle** | Short-lived request exchanges over pooled TCP connections | Persistent upgraded connection held open for the user session |
| **Per-Message Overhead** | Full HTTP headers & cookies on every poll request | Minimal 2–14 byte WebSocket frame headers after handshake |
| **Latency Under Load** | Bounded by polling interval (e.g., 5,000 ms average lag/waste) | Immediate server push (`< 50 ms` typical) after DB commit |
| **Authority & Mutations** | **Single source of truth** for writes, transactions, RBAC, and resync | Notification + diagnostic channel; never mutates queue/ticket state directly |

QueueLess intentionally combines both protocols:
- **REST APIs** execute all state-changing operations (`joinQueue`, `callNext`, `startServing`, `markServed`, `skip`, `cancel`, queue status transitions) inside atomic MongoDB Replica Set transactions and serve authoritative snapshots.
- **Socket.IO** pushes post-commit events (`ticket_created`, `ticket_called`, `queue_updated`, etc.) to subscribed clients and tracks transport health via application-level heartbeats.

---

## 2. TCP-Based Persistent Connections

1. **HTTP Upgrade Handshake**: A Socket.IO client first connects over HTTP (with optional HTTP long-polling fallback for strict corporate proxies) and performs a protocol upgrade (`HTTP/1.1 101 Switching Protocols`, `Upgrade: websocket`).
2. **Long-Lived TCP Socket**: Once upgraded, client and server communicate over a single persistent full-duplex TCP connection rather than opening repeated HTTP requests or waiting on client poll timers.
3. **Transport Framing & Heartbeats**:
   - **Transport-level Engine.IO heartbeat**: Configured on the Express HTTP server in `backend/src/config/socket.ts` with `pingInterval: 15000` (15 s) and `pingTimeout: 10000` (10 s) to detect half-open TCP drops promptly when mobile clients switch networks.
   - **Application-level RTT diagnostics**: In addition to Engine.IO's internal keepalive, authenticated frontends emit `ping` (`{ clientSentAt }`) every 10 seconds and measure exact round-trip latency from the server acknowledgement (`serverReceivedAt`).

---

## 3. Socket.IO Rooms, Authorization & Post-Commit Broadcasting

### Room Taxonomy (`backend/src/realtime/rooms.ts`)

| Room Pattern | Who Can Join | Payload Scope & Privacy |
| --- | --- | --- |
| `queue:<queueId>:customer` | `CUSTOMER` only if `queue.status === 'OPEN'` or customer has a ticket in that queue | **Strictly PII-free**: `queueId`, `ticketNumber`, `status`, `waitingCount`, `nowServingTicketNumber`, `estimatedWaitSeconds`. Never includes customer names, emails, or IDs. |
| `queue:<queueId>:staff` | `STAFF` assigned in `BusinessStaff.assignedQueues` or `ADMIN` owning the business | Operational ticket details including `customerName`, timestamps, and waiting position. |
| `business:<businessId>` | Owning `ADMIN` or assigned `STAFF` (auto-joined on connect) | Multi-queue business updates for staff/admin dashboards. |
| `user:<userId>` | Authenticated socket owner (`user.id`) only | Personal ticket lifecycle updates (`ticket_called`, `ticket_serving`, etc.). |

### Authorization & Anti-Bypass Guarantees
- **Handshake Auth (`socketAuth.ts`)**: Every WebSocket handshake must carry a valid short-lived JWT access token (`handshake.auth.token` or `Authorization: Bearer ...`) verified via `verifyAccessToken`. Missing, invalid, or expired tokens fail with `UNAUTHENTICATED`, `INVALID_TOKEN`, or `TOKEN_EXPIRED`.
- **Per-Subscription Authorization**: `join_queue_room` and `request_queue_sync` re-verify MongoDB ownership/assignment (`authorizeQueueRoomJoin`) on every invocation. Customers are denied `:staff` and `business:*` rooms; staff unassigned to a queue or admins from another business receive `QUEUE_ACCESS_FORBIDDEN` or `CROSS_BUSINESS_FORBIDDEN`.
- **No Duplicate Subscriptions**: `handlers.ts` checks `socket.rooms.has(room)` before calling `socket.join(room)`, while `SocketContext.tsx` ref-counts queue subscriptions across React mounts (preventing duplicate subscriptions under StrictMode).
- **Post-Commit Broadcasting**: Services (`ticket.service.ts`, `queue.service.ts`) invoke `emitTicketEvent` and `emitQueueUpdated` **strictly after** `withTransaction(...)` commits so subscribers never observe uncommitted/rolled-back writes.

### Event Catalog

- **Client -> Server**:
  - `join_queue_room` (`{ queueId }`, ack): authorizes and subscribes socket to customer or staff room.
  - `leave_queue_room` (`{ queueId }`, ack): unsubscribes socket from queue rooms.
  - `request_queue_sync` (`{ queueId }`, ack): re-authorizes user and returns current queue snapshot + caller-scoped ticket state.
  - `ping` (`{ clientSentAt }`, ack): returns `{ ok: true, clientSentAt, serverReceivedAt, serverTimestamp }`.
- **Server -> Client**:
  - `connection_status`: emitted on initial connection and room subscribe/unsubscribe.
  - `queue_updated`: sanitized queue counts, status, pace, `nowServingTicketNumber`, and estimated wait.
  - `ticket_created`, `ticket_called`, `ticket_serving`, `ticket_served`, `ticket_skipped`, `ticket_cancelled`: lifecycle broadcasts scoped per room (PII stripped on `:customer` room).

---

## 4. Latency Measurement, Reconnection & Authoritative Resynchronization

1. **Latency & Quality Classification**:
   - The client sends `ping` with `clientSentAt = Date.now()`, receives the server ack, computes `RTT = Date.now() - clientSentAt`, and maintains a 5-sample rolling average.
   - `GOOD`: connected with RTT `< 250 ms`; `DEGRADED`: RTT `>= 250 ms`, connecting, or reconnecting; `OFFLINE`: browser offline or socket disconnected.
2. **Exponential Backoff with Jitter**:
   - `socketClient.ts` configures `reconnectionDelay: 1000`, `reconnectionDelayMax: 15000`, and `randomizationFactor: 0.4` so thousands of mobile clients do not stampede the server simultaneously after a transient outage (thundering-herd prevention).
   - If reconnection fails with `TOKEN_EXPIRED`, `SocketContext` invokes the single-flight `refreshAccessToken()` lock (using the `HttpOnly` refresh cookie) before reconnecting.
3. **Authoritative Re-Sync After Reconnect**:
   - Because WebSocket frames missed while offline are not replayed infinitely, `SocketContext` automatically:
     1. Re-joins all active ref-counted `queue:*` rooms on reconnect (`connect` handler).
     2. Increments `diagnostics.resyncGeneration`, triggering mounted Customer (`DigitalTicketPage`, `CustomerDashboardPage`) and Staff (`StaffQueueManagementPage`, `WaitingListPage`, `StaffDashboardPage`) views to fetch authoritative state from REST endpoints (`/api/tickets/:id`, `/api/queues/:queueId/tickets`, `/api/tickets/me`).
