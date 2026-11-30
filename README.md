# Oil Supply & Delivery Management System (Backend ERP)

> Enterprise NestJS backend powering petroleum refinery distribution, wholesale dealer procurement, road tanker GPS dispatch, SAGA distributed transactions, and tamper-evident compliance auditing.

[![NestJS](https://img.shields.io/badge/NestJS-11.x-E0234E?logo=nestjs&logoColor=white)](https://nestjs.com/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.x-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1?logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![Redis](https://img.shields.io/badge/Redis-Cache_%26_Rate_Limit-DC382D?logo=redis&logoColor=white)](https://redis.io/)
[![RabbitMQ](https://img.shields.io/badge/RabbitMQ-Event_Bus-FF6600?logo=rabbitmq&logoColor=white)](https://www.rabbitmq.com/)
[![Tests](https://img.shields.io/badge/Tests-32%2F32_Passing-16A34A)](#test-suite--verification)

---

## System Architecture

```mermaid
flowchart LR
    Client["Next.js Web & Mobile App"] -->|"HTTPS / JWT Cookie & Bearer"| Guard["RedisThrottlerGuard + Role AuthGuard"]
    Guard -->XSS["XssSanitizerMiddleware"]
    XSS --> Facade["OrderFulfillmentFacade"]
    Facade --> Saga["SAGA 2PC Orchestrator"]
    Facade --> Strategy["PaymentStrategyResolver"]
    Facade --> Observer["OrderSubject Event Bus"]
    Saga --> DB[("PostgreSQL / TypeORM")]
    Observer --> MQ[["RabbitMQ Broker"]]
    Observer --> Mail["SMTP MailerService"]
    Facade --> Cache[("Redis Cache-Aside")]
```

---

## Key Engineering Highlights

### 1. Enterprise Design Patterns Suite (`src/patterns/`)
- **SAGA Pattern Orchestrator (`src/patterns/saga/`)**: Coordinates multi-step order fulfillment (Inventory Reservation, Escrow Authorization, Depot Allocation, Deliveryman Dispatch) with automatic compensating rollback on downstream failure.
- **Facade Pattern (`src/patterns/facade/`)**: Unifies multi-repository order validation, payment strategy execution, stock reservation, and event broadcasting inside `OrderFulfillmentFacade`.
- **Strategy Pattern (`src/patterns/strategy/`)**: Pluggable settlement engines for Commercial Petroleum Cards, Mobile Wallets (bKash / Nagad), and ISO-20022 SWIFT Wire Transfers.
- **Builder & Factory Method Patterns (`src/patterns/builder/`, `src/patterns/factory/`)**: Enforces volume, HazMat certification, and role-based actor instantiation across **Customer**, **Dealer**, **Supplier**, **Deliveryman**, and **Admin** domains.
- **Observer Pattern (`src/patterns/observer/`)**: Broadcasts supply-chain lifecycle events (`CREATED`, `CONFIRMED`, `DELIVERED`, `CANCELLED`) to email, audit log, real-time dispatch, and RabbitMQ observers.
- **Geo-Proximity Haversine Engine (`src/patterns/geo/`)**: Computes spherical distances (km) and transit ETAs between customer depots, refinery terminals, and nearby road tankers.
- **IoT Pub/Sub Telemetry Broker (`src/patterns/iot/`)**: Streams live road-tanker cargo temperature (°C), pressure (Bar), Coriolis flowmeter discharge (LPM), and GPS coordinates.
- **Tamper-Evident Cryptographic Audit Trail (`src/patterns/audit/`)**: Links operational records with SHA-256 hash chains and verifies chain integrity against unauthorized mutation.
- **Enterprise Load Balancer & RAG Knowledge Agent (`src/patterns/load-balancer/`, `src/patterns/ai/`)**: Supports Round-Robin, Weighted, Least-Connections, and IP-Hash routing alongside ASTM/API petroleum compliance retrieval.

### 2. Defense-in-Depth Security Architecture
- **Role-Based Access Control (RBAC)**: Strict JWT validation with role enforcement (`AdminAuthGuard` verifies `role === 'admin'` and blocks horizontal/vertical privilege escalation).
- **Distributed Brute-Force Protection**: `RedisThrottlerGuard` enforces per-IP sliding-window rate limits across all `/auth/signIn`, `/auth/register`, `/auth/forgot-password`, and `/auth/reset-password` endpoints.
- **CSPRNG Stateless OTP & Timing-Safe Verification**: Password reset codes use `crypto.randomInt(100000, 1000000)` signed with HMAC-SHA256 and verified via byte-length-checked `crypto.timingSafeEqual`.
- **Path Traversal & Upload Hardening**: `createSecureUploadOptions` enforces MIME/extension whitelists (`jpg`, `jpeg`, `png`, `webp`) and UUID filenames; `sendSafeUploadedImage` strips path traversal sequences (`CWE-22`).
- **Sensitive Data & XSS Sanitization**: All service responses strip `password` hashes before serialization, and `XssSanitizerMiddleware` strips `<script>`, inline event handlers, and `javascript:` URIs on incoming requests.

---

## Primary API Endpoints

| Domain | Method & Path | Auth / Guard | Description |
| :--- | :--- | :--- | :--- |
| **Health** | `GET /health` | Public | Container & load-balancer health check with uptime |
| **Catalog** | `GET /product/list` | Public (Cached) | List all petroleum products with supplier/dealer stock |
| **Product** | `POST /product/create` | `AuthGuard` | Publish a new petroleum grade with secure image upload |
| **Customer Auth** | `POST /customer/auth/signIn` | `RedisThrottlerGuard` | Authenticate customer & issue HTTP-only JWT cookie |
| **Password OTP** | `POST /customer/auth/forgot-password` | `RedisThrottlerGuard` | Dispatch 6-digit CSPRNG HMAC-signed OTP via email |
| **Customer Orders** | `POST /customer/:id/orders` | `AuthGuard` | Place retail or bulk order via `OrderFulfillmentFacade` |
| **Geo Partners** | `GET /customer/partners/nearby` | `AuthGuard` | Locate nearest suppliers & dealers via Haversine engine |
| **Dealer Orders** | `POST /dealer/orders` | `AuthGuard` | Place wholesale refinery procurement order |
| **Supplier Orders** | `PUT /supplier/orders/:id/confirm` | `AuthGuard` | Confirm or schedule refinery dispatch order |
| **Delivery Fleet** | `GET /deliveryman/orders/nearby` | `AuthGuard` | List active nearby consignments sorted by distance |
| **e-POD Delivery** | `PUT /deliveryman/orders/:id/complete` | `AuthGuard` | Complete offloading with 4-digit PIN & digital signature |
| **Admin Portal** | `GET /admin/getallusers` | `AdminAuthGuard` | Retrieve sanitized multi-role directory (Redis cached) |

---

## Quick Start

### 1. Local Development

```bash
# Install dependencies
npm install --legacy-peer-deps

# Start in watch mode (auto-falls back to in-memory SQLite if PostgreSQL is offline)
npm run start:dev

# Build for production
npm run build
```

### 2. Docker Container Deployment

```bash
# Build and run with non-root user and automated /health check
docker build -t osdms-backend .
docker run -p 8000:8000 --env-file .env osdms-backend
```

---

## Test Suite & Verification

```bash
# Run all unit, security regression, and E2E order-flow tests
npm test
```

```text
PASS src/patterns/e2e-order-flow.spec.ts
PASS src/patterns/patterns.spec.ts
PASS src/app.controller.spec.ts

Test Suites: 3 passed, 3 total
Tests:       32 passed, 32 total
```
