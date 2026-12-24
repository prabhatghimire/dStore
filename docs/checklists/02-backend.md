# Checklist — Backend API (`apps/api`)

## Foundation

- [x] NestJS app bootstrapped with global `/api/v1` prefix, DTO whitelist, CORS from env
- [x] Prisma schema, initial migration and seed script
- [x] `GET /health` includes DB check
- [x] Swagger UI at `/api/docs` outside production
- [x] Global error shape `{ statusCode, message, error }`

## Auth (`/auth`)

- [x] Admin login with email + password (bcrypt verify), JWT with role
- [x] Retailer `POST /otp/request`: 404 unknown, 403 pending/suspended, OTP hashed, 5-minute expiry, dev code returned only outside production
- [x] `POST /otp/verify`: max attempts, consumed marking, JWT with `retailerId`, returns profile
- [x] `POST /register`: creates PENDING retailer + user, duplicate phone rejected clearly
- [x] `GET /me`, `POST /device-token` (upsert)
- [x] Guards: `JwtAuthGuard`, `RolesGuard`, retailer scoping in service layer
- [x] Tests: admin login ok/bad, OTP request unknown/pending/approved, verify wrong code, replay blocked and ok, register duplicate

## Catalog (`/categories`, `/products`)

- [x] Categories: list active with counts, create, update, deactivate (blocked while active products exist)
- [x] Products: list with search, category filter, featured filter, pagination; hides inactive for retailers
- [x] Product detail; create with opening stock movement; update; soft delete
- [x] `POST /products/:id/stock` adjustment with movement, reject negative stock
- [x] `GET /products/:id/movements`
- [x] Tests: retailer cannot write, stock adjust rules, search/filter, inactive hidden

## Retailers (`/admin/retailers`)

- [x] List with filters, `total`, order count and balance
- [x] Create approved retailer directly
- [x] Approve pending (optional credit limit), suspend
- [x] Update profile and credit limit
- [x] Detail with stats
- [x] Tests: approve enables OTP login, suspend blocks login

## Orders (`/orders`, `/admin/orders`)

- [x] `POST /orders` (retailer): validation of active products, MOQ, stock, min order, credit limit; delivery charge from settings; snapshots; order number; first event
- [x] `GET /me/orders`, `GET /me/orders/:id` scoped to owner
- [x] `GET /admin/orders` filters + search, `GET /admin/orders/:id`
- [x] `PATCH /admin/orders/:id/status` transition table, stock deduction on DISPATCHED, khata credit entry for CREDIT orders, events with actor, timestamps
- [x] Cancel only before dispatch; stock untouched; reason stored
- [x] `POST /admin/orders/:id/record-delivery-payment` for COD, single collection, posts PAYMENT entry
- [x] Tests: full COD lifecycle, credit lifecycle, over-limit rejected, insufficient stock rejected, invalid transitions rejected, double dispatch rejected, double COD collection rejected, cross-retailer access 404

## Khata (`/me/khata`, `/admin/retailers/:id/ledger`, payments)

- [x] Ledger entries with running `balanceAfter` in transaction
- [x] `Retailer.outstanding` updated in same transaction
- [x] Retailer statement: balance, creditLimit, availableCredit, entries
- [x] Record payment (amount > 0, method enum), reference/note; payment history
- [x] Tests: credit sale increments balance, payment decrements, advance payment shows negative, statement ordering

## Dashboard (`/admin/dashboard`)

- [x] KPIs: orders today, pending, active retailers, pending approvals, low stock, total outstanding, month sales
- [x] Recent orders, low stock list, top products this month
- [x] Test: seeded data returns consistent aggregates

## Quality

- [x] Test database isolated (`dstore_test`), migrated and truncated between suites
- [x] All tests passing (`pnpm test:api`)
- [ ] Lint clean
- [x] Rate limiting on auth routes
- [ ] Production SMS gateway plugged into OTP request
- [x] Structured request logging with request id
- [ ] Load smoke on staging (100 concurrent catalogue/order reads)

## Open integration items (Phase 2 hooks only)

- [ ] Object storage upload for product images (URL field works now)
- [ ] Push sending service (token stored now)
- [ ] Payment gateway webhooks (manual recording works now)
- [ ] Accounting export (ledger `refType/refId` present now)
