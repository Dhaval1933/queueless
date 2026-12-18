# QueueLess 2.0 — MongoDB Database Architecture

This document describes the MongoDB collections, Mongoose schemas, index constraints, atomic ticket counter design, and replica set requirements for QueueLess 2.0.

---

## Entity-Relationship Diagram

```mermaid
erDiagram
    USERS ||--o{ BUSINESSES : "owns (ownerId)"
    USERS ||--o{ BUSINESS_STAFF : "assigned as (userId)"
    BUSINESSES ||--o{ BUSINESS_STAFF : "employs (businessId)"
    BUSINESSES ||--o{ QUEUES : "contains (businessId)"
    QUEUES ||--o{ TICKETS : "issues (queueId)"
    USERS ||--o{ TICKETS : "joins (customerId)"
    QUEUES ||--o{ QUEUE_EVENTS : "logs (queueId)"
    TICKETS ||--o{ QUEUE_EVENTS : "audits (ticketId)"
    USERS ||--o{ QUEUE_EVENTS : "performs (performedBy)"
    QUEUES ||--o{ SERVICE_HISTORIES : "records (queueId)"
    TICKETS ||--|| SERVICE_HISTORIES : "summarizes (ticketId)"
```

---

## Collections & Schemas

### 1. `users` (`User`)
| Field | Type | Constraints / Validation |
| :--- | :--- | :--- |
| `name` | `String` | Required, trimmed, 2–100 chars |
| `email` | `String` | Required, trimmed, lowercase, unique, regex-validated |
| `password` | `String` | Required, min 8 chars, `select: false` (excluded from queries & `toJSON`) |
| `role` | `String` | Enum: `CUSTOMER \| STAFF \| ADMIN`, default `CUSTOMER` |
| `createdAt`, `updatedAt` | `Date` | Managed by Mongoose `timestamps: true` |

### 2. `businesses` (`Business`)
| Field | Type | Constraints / Validation |
| :--- | :--- | :--- |
| `name` | `String` | Required, trimmed, 2–120 chars |
| `description` | `String` | Trimmed, max 1000 chars, default `""` |
| `address` | `String` | Required, trimmed, 4–300 chars |
| `ownerId` | `ObjectId` | Ref `User`, required |
| `operatingHours` | `OperatingHour[]` | Embedded sub-docs: `{ dayOfWeek (0–6 int), openTime (HH:MM), closeTime (HH:MM), isClosed }` |
| `createdAt`, `updatedAt` | `Date` | Managed by Mongoose `timestamps: true` |

### 3. `businessstaffs` (`BusinessStaff`)
| Field | Type | Constraints / Validation |
| :--- | :--- | :--- |
| `businessId` | `ObjectId` | Ref `Business`, required |
| `userId` | `ObjectId` | Ref `User`, required |
| `assignedQueues` | `ObjectId[]` | Array of Ref `Queue`, default `[]` |
| `createdAt`, `updatedAt` | `Date` | Managed by Mongoose `timestamps: true` |

### 4. `queues` (`Queue`)
| Field | Type | Constraints / Validation |
| :--- | :--- | :--- |
| `businessId` | `ObjectId` | Ref `Business`, required |
| `name` | `String` | Required, trimmed, 2–120 chars |
| `description` | `String` | Trimmed, max 500 chars, default `""` |
| `status` | `String` | Enum: `OPEN \| PAUSED \| CLOSED`, default `OPEN` |
| `averageServiceTime` | `Number` | Seconds, required, default `300`, range `10–14400` |
| `currentTicketCounter` | `Number` | Integer, required, default `0`, min `0` |
| `createdAt`, `updatedAt` | `Date` | Managed by Mongoose `timestamps: true` |

### 5. `tickets` (`Ticket`)
| Field | Type | Constraints / Validation |
| :--- | :--- | :--- |
| `queueId` | `ObjectId` | Ref `Queue`, required |
| `customerId` | `ObjectId` | Ref `User`, required |
| `ticketNumber` | `Number` | Integer, required, min `1` |
| `status` | `String` | Enum: `WAITING \| CALLED \| SERVING \| SERVED \| SKIPPED \| CANCELLED \| NO_SHOW`, default `WAITING` |
| `joinedAt` | `Date` | Required, default `Date.now` |
| `calledAt` | `Date \| null` | Default `null` |
| `servingStartedAt` | `Date \| null` | Default `null` |
| `servedAt` | `Date \| null` | Default `null` |
| `createdAt`, `updatedAt` | `Date` | Managed by Mongoose `timestamps: true` |

### 6. `queueevents` (`QueueEvent`)
Append-only operational audit trail for queue and ticket transitions.

| Field | Type | Constraints / Validation |
| :--- | :--- | :--- |
| `queueId` | `ObjectId` | Ref `Queue`, required |
| `ticketId` | `ObjectId \| null` | Ref `Ticket`, default `null` |
| `eventType` | `String` | Enum: `QUEUE_CREATED \| QUEUE_OPENED \| QUEUE_PAUSED \| QUEUE_CLOSED \| TICKET_JOINED \| TICKET_CALLED \| TICKET_SERVING \| TICKET_SERVED \| TICKET_SKIPPED \| TICKET_CANCELLED \| TICKET_NO_SHOW \| TICKET_RECALLED` |
| `performedBy` | `ObjectId` | Ref `User`, required |
| `metadata` | `Mixed` | Flexible payload (e.g., counter label, previous status), default `{}` |
| `createdAt` | `Date` | Managed by Mongoose (`updatedAt: false`) |

### 7. `servicehistories` (`ServiceHistory`)
Clean numerical training & analytics records written upon ticket completion.

| Field | Type | Constraints / Validation |
| :--- | :--- | :--- |
| `queueId` | `ObjectId` | Ref `Queue`, required |
| `ticketId` | `ObjectId` | Ref `Ticket`, required, unique |
| `waitingDuration` | `Number` | Seconds, required, min `0` |
| `serviceDuration` | `Number` | Seconds, required, min `0` |
| `createdAt` | `Date` | Managed by Mongoose (`updatedAt: false`) |

---

## Index Catalog & Invariants

| Collection | Index Key(s) | Options | Purpose |
| :--- | :--- | :--- | :--- |
| `users` | `{ email: 1 }` | `unique: true` | Login lookup & uniqueness |
| `users` | `{ role: 1 }` | `idx_user_role` | Admin role filtering |
| `businesses` | `{ ownerId: 1, name: 1 }` | `unique: true` | Prevent duplicate business names per owner |
| `businesses` | `{ ownerId: 1, createdAt: -1 }` | `idx_business_owner_recent` | Fast owner dashboard business listing |
| `businesses` | `{ createdAt: -1 }` | `idx_business_created_at` | Public directory sorting |
| `businessstaffs` | `{ businessId: 1, userId: 1 }` | `unique: true` | One staff membership record per business/user |
| `businessstaffs` | `{ assignedQueues: 1 }` | `idx_staff_assigned_queues` | Queue authorization checks |
| `queues` | `{ businessId: 1, name: 1 }` | `unique: true` | Unique queue names within a business |
| `queues` | `{ businessId: 1, status: 1 }` | `idx_queue_business_status` | Public open-queue queries |
| `queues` | `{ status: 1, createdAt: -1 }` | `idx_queue_active_status` | Global active-queues listing |
| `queues` | `{ publicCode: 1 }` | `uniq_queue_public_code` | Opaque public QR lookup without exposing internal `_id` |
| `tickets` | `{ queueId: 1, customerId: 1 }` | `unique: true`, **`partialFilterExpression: { status: { $in: ["WAITING", "CALLED", "SERVING"] } }`** | **Prevents duplicate active tickets per customer per queue**, while allowing re-join once a ticket reaches `SERVED`, `CANCELLED`, `NO_SHOW`, or `SKIPPED` |
| `tickets` | `{ queueId: 1 }` | `unique: true`, **`partialFilterExpression: { status: "SERVING" }`** | **Enforces at most one `SERVING` ticket per queue** |
| `tickets` | `{ queueId: 1, ticketNumber: 1 }` | `unique: true` | Guarantees strictly unique sequence numbers per queue |
| `tickets` | `{ queueId: 1, status: 1, ticketNumber: 1 }` | `idx_queue_status_call_next` | Powers atomic FIFO `Call Next` (`findOneAndUpdate`) and waiting count queries |
| `tickets` | `{ customerId: 1, createdAt: -1 }` | `idx_customer_ticket_history` | Fast customer history pagination |
| `queueevents` | `{ queueId: 1, createdAt: -1 }` | `idx_queue_event_timeline` | Queue timeline feed |
| `servicehistories` | `{ ticketId: 1 }` | `unique: true` | Prevents duplicate completion metrics per ticket |
| `servicehistories` | `{ queueId: 1, createdAt: -1 }` | `idx_history_queue_recent` | Rolling service time & ML training export |

---

## Atomic Ticket Number Generation

QueueLess 2.0 **never** calculates ticket numbers via `countDocuments() + 1` (which fails under concurrent joins and breaks if tickets are deleted or archived).

Instead, `QueueRepository.incrementTicketCounterAtomic` (wrapped by `TicketNumberService.allocateNextTicketNumber`) executes a single atomic MongoDB write:

```ts
Queue.findOneAndUpdate(
  { _id: queueId },
  { $inc: { currentTicketCounter: 1 } },
  { new: true, session }
);
```

Because MongoDB holds an exclusive document-level write lock during `findOneAndUpdate`, concurrent join requests always receive strictly distinct, monotonically increasing `ticketNumber` values.

---

## MongoDB Replica Set Requirement (Multi-Document Transactions)

Multi-document ACID transactions (implemented in `src/config/transaction.ts` via `runInTransaction` and `session.withTransaction`) **require MongoDB to run as a Replica Set** (standalone `mongod` instances do not maintain an oplog and will reject transactions).

- **Production / Staging (MongoDB Atlas):** MongoDB Atlas clusters run as replica sets out of the box (`hello.setName` is present).
- **Local Self-Hosted Development:** Start `mongod` with `--replSet rs0` and run `rs.initiate()` once in `mongosh`:
  ```bash
  mongod --replSet rs0 --dbpath /data/db
  mongosh --eval "rs.initiate()"
  ```
- **Runtime Verification:** `GET /api/health` exposes `database.replicaSet` (`true` / `false`), and `runInTransaction` explicitly verifies replica set availability and retries transient `WriteConflict` (`112`) errors up to 3 times.
