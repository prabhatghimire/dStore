# Architecture

**Status:** Phase 1 baseline · **Last updated:** 17 December 2026

## 1. Shape of the system

```
┌──────────────────────┐        ┌──────────────────────┐
│  Retailer app + web  │        │  Admin panel         │
│  RN · Next.js        │        │  Next.js (App Router)│
│  Android · iOS · web │        │  Tailwind CSS        │
└──────────┬───────────┘        └──────────┬───────────┘
           │ HTTPS / REST (JSON)           │ HTTPS / REST (JSON)
           └──────────────┬────────────────┘
                          ▼
              ┌───────────────────────┐
              │  API — NestJS         │
              │  /api/v1              │
              │  JWT auth + roles     │
              │  Orders · Catalog ·   │
              │  Khata · Payments     │
              └──────────┬────────────┘
                         │ Prisma
                         ▼
              ┌───────────────────────┐
              │  PostgreSQL 18        │
              └───────────────────────┘
        Later: Redis (cache/queues), S3-compatible file storage,
        push (Expo), SMS gateway, eSewa/Khalti, IRD CBMS
```

One API serves all three clients (retailer mobile app, retailer web app, admin panel). All business rules live in the API; the clients are renderers. This is the single most important design rule: it is what keeps the app and the web panel from disagreeing about stock or balances.

## 2. Stack decisions

| Layer | Choice | Why |
| --- | --- | --- |
| Mobile | React Native with Expo, TypeScript | One codebase for Android and iOS; matches the proposal; OTA-friendly |
| Retailer web | Next.js App Router, Tailwind CSS, TypeScript | Same retailer flows for counter PCs and tablets; shares the API contract and UI rules with the mobile app |
| Admin web | Next.js App Router, Tailwind CSS, TypeScript | Fast to build tables and forms; server components for the shell, client components for interactive tables |
| API | NestJS 11 (Express adapter), TypeScript | Modules map one-to-one to the checklist; DI makes testing and guards predictable |
| ORM | Prisma 6 | Typed schema, migrations, readable seed script |
| Database | PostgreSQL 18 | Transactions for stock + ledger, numeric money columns |
| Auth | JWT (bearer), bcryptjs hashes | Stateless; role guard (`ADMIN`, `MANAGER`, `RETAILER`) plus retailer scoping |
| Validation | class-validator / class-transformer DTOs | Whitelist input, reject unknown fields |
| API docs | OpenAPI generated at `/api/docs` (Swagger UI in non-production) | Living contract while the app is being built |
| Tests | Jest + Supertest against `dstore_test` | Order, stock and khata rules are tested end to end through HTTP |

No Redis, queues, file store or third-party gateways are required to run the MVP. Their integration points are noted below so they can be added without reshaping the app.

## 3. API modules

| Module | Responsibility | Key rules |
| --- | --- | --- |
| `auth` | Admin login, retailer OTP request/verify, registration request | Dev OTP is fixed `123456` and returned only when `NODE_ENV !== production`; production requires an SMS gateway |
| `users` / `retailers` | Retailer profiles, approval, credit limit | Pending retailers cannot log in to order; only APPROVED can transact |
| `catalog` | Categories, products, search, featured flag | Soft delete via `isActive`; public list hides inactive |
| `inventory` | Stock quantity per product, stock movements | Stock changes only through movements; order dispatch writes an `ORDER_OUT` movement |
| `orders` | Cart-to-order, lifecycle, history | One transaction for status change + stock + ledger; no negative stock |
| `khata` | Credit ledger, balances, payments | Append-only ledger; `balanceAfter` is computed in the same transaction; a `CREDIT` entry is a DEBIT (the shop owes more) and a `PAYMENT` is a CREDIT (it owes less); undelivered credit orders are reported as `pendingCredit` against the limit |
| `dashboard` | KPIs and lists for the admin home | Read-only aggregates |
| `notifications` | In-app updates for retailers (order status, account changes, khata payments, office messages) | Created in the same transaction as the change that triggers them; read/unread per shop |
| `health` | Liveness probe | Public |

## 4. Order lifecycle

```
PLACED ──► APPROVED ──► DISPATCHED ──► DELIVERED
  │            │
  ├─► ON_HOLD ─┤
  │      │
  ▼      ▼
CANCELLED
```

- **PLACED** — created by retailer. Stock not touched, khata not touched. Credit-limit check is done here: for `CREDIT` orders `outstanding + pendingCredit + order total ≤ creditLimit`, where `pendingCredit` is the sum of this shop's open credit orders (`PLACED`, `ON_HOLD`, `APPROVED`) whose khata debit has not been posted yet (D-16).
- **APPROVED / ON_HOLD** — office decision. No stock or ledger effect.
- **DISPATCHED** — stock is reduced for each line (`ORDER_OUT`); for `CREDIT` orders a `CREDIT`/`DEBIT` ledger entry is added with the order total (`refType ORDER`). Guard: stock must be sufficient at dispatch. The order leaves `pendingCredit` at this point because the debit is now on the ledger.
- **DELIVERED** — terminal. For `COD` orders, marking delivered posts a `CREDIT`/`DEBIT` ledger entry for the order total (`refType ORDER`, note "Cash on delivery sale — order …") so the sale is on the statement as a receivable. The admin then records the collection (prompted in the order detail); that posts a `PAYMENT`/`CREDIT` ledger entry for the same total with the same `refType ORDER` / `refId`, plus a `Payment` row, netting the balance back to zero. Collection is single-shot: the order row is locked and `Order.codCollectedAt` is set.
- **CANCELLED** — only allowed before dispatch in the MVP; no reversal needed because nothing moved.

Note on COD accounting (D-15): COD uses the same khata ledger as credit sales. Between delivery and cash collection the shop's `outstanding` includes the COD sale, exactly as it includes an unpaid credit sale. Once the collection is recorded, the sale debit and the payment credit cancel out and the statement shows both lines. A retailer's `outstanding` is the sum of all ledger entries for both payment methods, so it is only meaningful alongside `pendingCredit` and the statement (which both show).

## 5. Stock and money rules

- `Product.stockQty` is an integer count of selling units; it may not go below zero.
- Every change to stock writes a `StockMovement` with `qtyChange`, `type`, optional `refId`.
- Money is `Decimal(12,2)`; NPR has no paise in practice but decimals avoid rounding surprises.
- `Order.subtotal = Σ(qty × unitPrice)`, `total = subtotal + deliveryCharge`; delivery charge comes from settings (free above threshold).
- Product name, unit and price are snapshotted on `OrderItem` so historic orders do not change when the catalogue does.
- Ledger balance is per retailer; a negative balance means the shop has paid in advance.
- Available credit for new credit orders is `creditLimit − outstanding − pendingCredit`, where `pendingCredit` is the sum of the shop's `PLACED`, `ON_HOLD` and `APPROVED` credit orders (not yet debited; D-16).

## 6. Security

- Passwords: bcrypt (cost 10). Admin/MANAGER only.
- OTP: 6 digits, 5-minute expiry, max 5 attempts, stored hashed (bcrypt) in `OtpCode`. Dev mode returns the code in the response for test accounts; production must plug an SMS provider (Sparrow/ESewa SMS) and never return the code.
- JWT: `sub`, `role`, `retailerId`; 7-day expiry for retailer app, 12 hours for admin panel. Secret from `JWT_SECRET`.
- Guards: `JwtAuthGuard` + `RolesGuard`; every retailer route scopes to `req.user.retailerId` — a retailer can never read another retailer's order or ledger.
- DTO whitelisting (`forbidNonWhitelisted: true`) on every write route.
- CORS restricted to configured origins (`CORS_ORIGINS`).
- Rate limiting: `@nestjs/throttler` on the auth routes only (10 requests/min per IP per route; `AUTH_RATE_LIMIT`/`AUTH_RATE_TTL_MS` override), returning 429 with a friendly message and `Retry-After`. Catalogue and order traffic is not throttled.
- No secrets in the repo; `.env` is git-ignored, `.env.example` is the contract.

## 7. Environments

| Environment | Purpose | Data | API URL pattern |
| --- | --- | --- | --- |
| Local | Developer machines | Seeded demo data | API `http://localhost:4000/api/v1` · shop web `http://localhost:3002` |
| Staging | Weekly demos, UAT | Copy of catalogue, anonymised retailers | `https://staging-api.<domain>` / `https://staging-admin.<domain>` / `https://staging-shop.<domain>` |
| Production | Live | Real | `https://api.<domain>` / `https://admin.<domain>` / `https://shop.<domain>` |

Hosting target: client-owned cloud account, Docker images for API and admin, managed PostgreSQL, object storage for product images (later phase), CDN for the admin. Expo EAS builds for the app.

## 8. Observability and operations

- API: one JSON line per request on stdout (`level`, `msg: "request"`, `time`, `requestId`, method, path without query string, status, `durationMs`, plus `userId`/`role`/`retailerId` when signed in). Every response carries `X-Request-Id` (a safe caller value is echoed, otherwise a UUID is generated) so a client report can be matched to its log line; `/api/v1/health` is never logged and `REQUEST_LOG=off` mutes the lines while keeping the header. Health check `/api/v1/health`; error responses shaped `{ statusCode, message, error }`.
- Database: nightly logical backup plus weekly restore test; documented in the handover checklist.
- Backups and retention are the client's accounts; the repository documents the commands.
- PostHog product analytics in the retailer web and mobile clients: opt-in through env tokens, identify by shop id only, autocapture and session replay off (`docs/09`).
- Later: Sentry for app + admin, uptime monitor on `/health`.

## 9. Extension points (so later phases do not hurt)

| Future need | Built-in hook today |
| --- | --- |
| Scheme / quantity-break pricing | `OrderItem.unitPrice` snapshot + pricing resolved in one service method |
| Delivery app | `Order` already has delivery fields stub (`deliveryDate`, `notes`); add `Delivery` table and `DELIVERY_AGENT` role later |
| Online payments | Payments are already a ledger; add gateway reference + webhook handler |
| Multi-warehouse | `StockMovement` is append-only; add `warehouseId` later |
| Accounting / IRD | Ledger entries carry `refType/refId`; export service later |
| Push notifications | `DeviceToken` table exists; sending service added in Phase 2 |
| Offline-first | Mobile data layer is isolated under `apps/mobile/src/api` so a cache/sync layer can wrap it |
