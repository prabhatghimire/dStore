# API Plan — `/api/v1`

**Status:** Phase 1 contract. Live OpenAPI is served at `/api/docs` (Swagger UI) when `NODE_ENV !== production`.

The retailer mobile app (`apps/mobile`) and the retailer web app (`apps/web`) are both clients of the same `/me/*` endpoints; there is no web-specific API.

All responses are JSON. Errors use the Nest shape `{ "statusCode": 400, "message": "…" | ["…"], "error": "Bad Request" }`. Authenticated routes expect `Authorization: Bearer <token>`.

## 1. Auth

| Method | Path | Access | Body / query | Result |
| --- | --- | --- | --- | --- |
| POST | `/auth/admin/login` | public | `{ email, password }` | `{ token, user }` |
| POST | `/auth/otp/request` | public | `{ phone }` | `{ sent: true, devCode? }` — 404 if no account, 403 if pending/suspended (with status so the app can show the right message) |
| POST | `/auth/otp/verify` | public | `{ phone, code }` | `{ token, retailer }` |
| POST | `/auth/register` | public | `{ phone, name, shopName, address?, area? }` | `{ status: "PENDING", message }` |
| POST | `/auth/device-token` | retailer/admin | `{ token, platform }` | `{ ok: true }` |

Auth routes (`/auth/admin/login`, `/auth/otp/request`, `/auth/otp/verify`, `/auth/register`) are rate limited to 10 requests per minute per IP per route (`AUTH_RATE_LIMIT`, `AUTH_RATE_TTL_MS`), answering `429 { statusCode, message }` with a `Retry-After` header. Other routes are not throttled.
| GET | `/auth/me` | any | — | `{ user, retailer? }` |

Retailer token claims: `{ sub: userId, role: "RETAILER", retailerId }`. Admin claims: `{ sub, role: "ADMIN" | "MANAGER" }`.

## 2. Retailer app (`RETAILER` unless noted)

| Method | Path | Purpose / notes |
| --- | --- | --- |
| GET | `/me/profile` | Profile: shop, owner, phone, address, area, PAN/VAT, credit limit, outstanding, stats (orders, delivered, open, total sales); `availableCredit` here is `creditLimit − outstanding` only — use `GET /me/khata` for the limit available to new credit orders |
| PATCH | `/me/profile` | Update `shopName`, `address`, `area` only |
| GET | `/me/khata?take=&skip=` | `{ balance, creditLimit, pendingCredit, availableCredit, entries[], total }` — `availableCredit = creditLimit − balance − pendingCredit`; `pendingCredit` is the total of this shop's `PLACED`, `ON_HOLD` and `APPROVED` credit orders (not yet debited, D-16) |
| GET | `/me/orders?status=&search=&take=&skip=` | Own orders, newest first, summary + items; `search` matches the order number (case-insensitive). Returns `{ items, total, counts }` where `counts` has `ALL` plus one count per status (computed before the status filter, after the search filter) |
| GET | `/me/orders/:id` | Own order with items, events (status timeline) and delivery/COD fields (`dispatchedAt`, `deliveredAt`, `codCollectedAt`) |
| GET | `/me/notifications?take=&skip=` | Own in-app notifications, newest first: `{ items, total, unread }` |
| PATCH | `/me/notifications/:id/read` | Marks one notification read (404 if it belongs to another shop) |
| POST | `/me/notifications/read-all` | Marks every unread notification read; returns `{ updated }` |

Notifications are also written in the same transaction when the office approves or suspends a shop (`type: ACCOUNT`) and when the office records a khata payment (`type: PAYMENT`; COD collection is covered by the order status update instead). Office messages sent from the admin panel use `type: MESSAGE`. Order status changes use `type: ORDER_STATUS` with `orderId` set.

## 3. Catalog (auth: any; admin writes)

| Method | Path | Access | Notes |
| --- | --- | --- | --- |
| GET | `/categories` | any | Active categories with product counts, sorted by `sortOrder, name` |
| GET | `/products?search=&categoryId=&featured=&take=&skip=` | any | Active products only; search on name, brand, SKU |
| GET | `/products/:id` | any | Product detail |
| POST | `/categories` | admin | `{ name, imageUrl?, sortOrder? }` |
| PATCH | `/categories/:id` | admin | partial |
| DELETE | `/categories/:id` | admin | deactivates; rejected if it still has active products |
| POST | `/products` | admin | `{ sku, name, categoryId, brand?, description?, imageUrl?, unit, price, mrp?, moq?, stockQty?, lowStockThreshold?, isFeatured? }` — opening stock writes a `PURCHASE_IN` movement |
| PATCH | `/products/:id` | admin | partial; `stockQty` is **not** editable here (use stock endpoint) |
| DELETE | `/products/:id` | admin | soft delete (`isActive=false`) |
| POST | `/products/:id/stock` | admin | `{ qtyChange, note? }` adjustment; rejects stock below zero |
| GET | `/products/:id/movements` | admin | Recent stock movements |

## 4. Orders — admin (`ADMIN`, `MANAGER`)

| Method | Path | Purpose / notes |
| --- | --- | --- |
| GET | `/admin/orders?status=&retailerId=&search=&take=&skip=` | Queue; search by order number, shop name, phone; returns `{ items, total, counts }` (`counts` before the status filter) |
| GET | `/admin/orders/:id` | Detail + items + events + retailer summary |
| PATCH | `/admin/orders/:id/status` | `{ status, note? }` — validated transition table below; `note` is required for `CANCELLED` |
| POST | `/admin/orders/:id/record-delivery-payment` | For COD delivered orders: `{ method?, reference?, note? }` (`method` defaults to `CASH`) — posts `Payment` + `PAYMENT` ledger entry for the order total with `refType ORDER` / `refId` order id (offsets the COD sale debit from `DELIVERED`), sets `codCollectedAt`; rejects a second collection and non-COD or non-DELIVERED orders |

Allowed transitions:

| From | To |
| --- | --- |
| PLACED | APPROVED, ON_HOLD, CANCELLED |
| ON_HOLD | APPROVED, CANCELLED |
| APPROVED | DISPATCHED, CANCELLED |
| DISPATCHED | DELIVERED |
| DELIVERED | — |
| CANCELLED | — |

Side effects: `DISPATCHED` deducts stock, sets `dispatchedAt`, and posts a `CREDIT` ledger debit entry for credit orders; `DELIVERED` sets `deliveredAt` and, for COD orders, posts a `CREDIT` ledger debit entry for the order total ("Cash on delivery sale — order …") which the COD collection then offsets with a `PAYMENT` credit entry (D-15); `CANCELLED` accepts `note` as reason. Every change appends an `OrderEvent`.

## 5. Orders — retailer (`RETAILER`)

| Method | Path | Body | Notes |
| --- | --- | --- | --- |
| POST | `/orders` | `{ items: [{ productId, qty }], paymentMethod: "COD" \| "CREDIT", notes?, deliveryDate? }` | Validates active products, MOQ, stock, min order value; for `CREDIT` requires `outstanding + pendingCredit + total ≤ creditLimit` (D-16); computes delivery charge; snapshots product name/unit/price; returns order detail |
| GET | `/me/orders` | — | See §2 |
| GET | `/me/orders/:id` | — | 404 if not owned |

## 6. Retailers — admin

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/admin/retailers?status=&search=` | List with balance and order count |
| POST | `/admin/retailers` | Create an approved retailer directly `{ phone, name, shopName, address?, area?, panVat?, creditLimit? }` |
| GET | `/admin/retailers/:id` | Detail with stats |
| PATCH | `/admin/retailers/:id` | `{ shopName?, ownerName?, address?, area?, panVat?, creditLimit?, status? }` |
| POST | `/admin/retailers/:id/approve` | PENDING → APPROVED (optional `creditLimit`) |
| POST | `/admin/retailers/:id/suspend` | APPROVED → SUSPENDED |
| POST | `/admin/retailers/:id/payments` | `{ amount, method, reference?, note?, receivedAt? }` — record khata payment |
| POST | `/admin/retailers/:id/notifications` | `{ title ≤ 80, body ≤ 300 }` — send an office message to the shop's in-app notifications |
| GET | `/admin/retailers/:id/ledger?take=&skip=` | Same statement shape as `GET /me/khata`: `{ balance, creditLimit, pendingCredit, availableCredit, entries[], total }` |
| GET | `/admin/retailers/:id/payments` | Payment history `{ items, total }` |

## 7. Settings and dashboard — admin

| Method | Path | Result |
| --- | --- | --- |
| GET | `/settings` | `{ deliveryCharge, freeDeliveryAbove, minOrderValue, storeNotice, officePhone }` (any authenticated user) |
| PATCH | `/settings` | Partial update of the same fields (`deliveryCharge`, `freeDeliveryAbove`, `minOrderValue` ≥ 0, `storeNotice` ≤ 300 chars, `officePhone` ≤ 20 chars of digits/space/`+`/`-`/`(`/`)`) |
| GET | `/admin/dashboard` | `{ kpis: { ordersToday, pendingOrders, activeRetailers, pendingApprovals, lowStockCount, totalOutstanding, monthSales, deliveredThisMonth }, recentOrders[], actionOrders[], lowStockProducts[], topProductsMonth[] }` — `actionOrders` are the oldest `PLACED` / `ON_HOLD` orders; `monthSales` counts `DISPATCHED` + `DELIVERED` orders created this month |

## 8. Health

`GET /health` → `{ status: "ok", db: "up", time }`.

## 9. Conventions

- Money in responses is a JSON number with 2 decimals (NPR). In the database `Decimal(12,2)`.
- Pagination: `take` (default 20, max 100), `skip`; list responses return `{ items, total }`.
- Dates are ISO-8601 UTC.
- `POST /orders` is the only retailer write besides profile, OTP and device token.
- No endpoint ever accepts `retailerId` from a retailer to select data; scoping comes from the token.
