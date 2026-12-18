# Data Model

**Status:** Phase 1 · **Source of truth:** `apps/api/prisma/schema.prisma`

## 1. Entities

```
User ──1:0..1── Retailer ──1:n── Order ──1:n── OrderItem ──n:1── Product
 │                  │                └──1:n── OrderEvent                 │
 │                  ├──1:n── LedgerEntry                                 │
 │                  ├──1:n── Payment                                     │
 │                  └──1:n── DeviceToken         Product ──n:1── Category │
 │                                                 Product ──1:n── StockMovement
 └──1:n── OtpCode
```

## 2. Tables and fields

### User
| Field | Type | Notes |
| --- | --- | --- |
| id | uuid | PK |
| name | string | |
| phone | string? unique | retailers log in by phone |
| email | string? unique | admins log in by email |
| passwordHash | string? | admin/manager only |
| role | enum `ADMIN`, `MANAGER`, `RETAILER` | |
| isActive | bool | default true |
| createdAt / updatedAt | datetime | |

### Retailer
| Field | Type | Notes |
| --- | --- | --- |
| id | uuid | PK |
| userId | uuid unique | → User |
| shopName | string | |
| ownerName | string | |
| address | string? | |
| area | string? | delivery area / beat |
| panVat | string? | |
| status | enum `PENDING`, `APPROVED`, `SUSPENDED` | default PENDING |
| creditLimit | decimal(12,2) | default 0 |
| outstanding | decimal(12,2) | cached ledger balance, updated in the same transaction as ledger writes |
| createdAt / updatedAt | datetime | |

Rules: `status` must be `APPROVED` to place orders. `outstanding` is written only by the ledger service. `outstanding` can be negative (advance).

### OtpCode
`id`, `userId?`, `phone`, `codeHash`, `expiresAt`, `attempts`, `consumedAt?`, `createdAt`. Latest unconsumed, unexpired row for the phone is used for verification.

### Category
`id`, `name`, `slug` unique, `imageUrl?`, `sortOrder` (int, default 0), `isActive` (default true), timestamps.

### Product
| Field | Type | Notes |
| --- | --- | --- |
| id | uuid | PK |
| sku | string unique | |
| name | string | |
| categoryId | uuid | → Category |
| brand | string? | |
| description | string? | |
| imageUrl | string? | |
| unit | string | selling unit, e.g. "bag 25kg", "ctn 30 pcs" |
| price | decimal(12,2) | per selling unit |
| mrp | decimal(12,2)? | optional reference |
| moq | int | minimum order quantity, default 1 |
| stockQty | int | default 0, never negative |
| lowStockThreshold | int | default 10 |
| isActive | bool | soft delete |
| isFeatured | bool | shown on app home |
| createdAt / updatedAt | datetime | |

### StockMovement
`id`, `productId`, `type` (`PURCHASE_IN`, `ORDER_OUT`, `ADJUSTMENT`, `RETURN`), `qtyChange` (int, signed), `note?`, `refType?`, `refId?`, `createdById?`, `createdAt`. Append-only.

### Order
| Field | Type | Notes |
| --- | --- | --- |
| id | uuid | PK |
| orderNo | string unique | sequential, e.g. `DS-2026-000123` |
| retailerId | uuid | → Retailer |
| status | enum `PLACED`, `APPROVED`, `ON_HOLD`, `DISPATCHED`, `DELIVERED`, `CANCELLED` | default PLACED |
| paymentMethod | enum `COD`, `CREDIT` | |
| subtotal / deliveryCharge / total | decimal(12,2) | |
| notes | string? | retailer notes |
| deliveryDate | date? | requested date |
| cancelReason | string? | |
| createdAt / updatedAt | datetime | |
| dispatchedAt / deliveredAt | datetime? | |
| codCollectedAt | datetime? | set once when the COD collection is recorded (guards double collection) |

### OrderItem
`id`, `orderId`, `productId`, `productName`, `unit`, `qty` (int), `unitPrice` decimal(12,2), `lineTotal` decimal(12,2).

### OrderEvent
`id`, `orderId`, `fromStatus?`, `toStatus`, `note?`, `actorId?`, `actorRole`, `createdAt`. Append-only status history shown in the app timeline.

### LedgerEntry (khata)
| Field | Type | Notes |
| --- | --- | --- |
| id | uuid | PK |
| retailerId | uuid | → Retailer |
| type | enum `CREDIT`, `PAYMENT`, `ADJUSTMENT` | |
| amount | decimal(12,2) | always positive |
| direction | enum `DEBIT`, `CREDIT` | DEBIT increases what the shop owes; CREDIT reduces it. Derived from type, stored for clarity |
| balanceAfter | decimal(12,2) | running balance in the same transaction |
| refType / refId | string? | e.g. `ORDER` / order id, `PAYMENT` / payment id |
| note | string? | |
| createdAt | datetime | |
| createdById | uuid? | |

Sign convention: `outstanding = Σ(DEBIT) − Σ(CREDIT)`. A `CREDIT` ledger entry is a DEBIT to the shop (it owes more): it is written for a credit sale at dispatch and for a COD sale at delivery. A `PAYMENT` is a CREDIT (it owes less): the COD collection is recorded as a `PAYMENT` entry pointing at the order (`refType ORDER`, `refId` order id), so the delivery debit and the collection credit cancel out (D-15).

### Payment
`id`, `retailerId`, `amount` decimal(12,2), `method` enum `CASH`, `ESEWA`, `KHALTI`, `BANK`, `CHEQUE`, `reference?`, `note?`, `receivedAt`, `createdById`, `createdAt`. Every payment creates a `LedgerEntry` of type `PAYMENT` (direction CREDIT) in the same transaction. Normally the ledger line points at the payment (`refType PAYMENT`, `refId` payment id); a COD collection overrides this to point at the order.

### Counter
`key` PK (e.g. `order-2026`), `value` int. Row-locked inside the order transaction to generate sequential order numbers without duplicates.

### DeviceToken
`id`, `userId`, `token` unique, `platform` (`IOS`, `ANDROID`, `WEB`), `createdAt`, `lastSeenAt`. Upserted by the app on login.

### Setting
Single-row key/value table: `key` PK, `value` string, `updatedAt`. Seeded keys: `delivery_charge` (100), `free_delivery_above` (5000), `min_order_value` (1000), `store_notice`.

## 3. Transaction rules

1. **Place order:** load products → validate active, qty ≥ moq, qty ≤ stock, compute totals → if `CREDIT`, lock retailer (`SELECT … FOR UPDATE`), sum open credit orders (`PLACED`, `ON_HOLD`, `APPROVED`) as `pendingCredit`, and check `outstanding + pendingCredit + total ≤ creditLimit` → insert Order + Items + first OrderEvent.
2. **Dispatch order:** in one transaction, lock order row, re-check stock under product row locks, decrement `Product.stockQty`, insert `ORDER_OUT` movements, for `CREDIT` orders append `LedgerEntry(type CREDIT, direction DEBIT, refType ORDER)`, update `Retailer.outstanding`, set `dispatchedAt` + status + event.
3. **Deliver COD order:** lock order row, append `LedgerEntry(type CREDIT, direction DEBIT, refType ORDER, refId order id, note "Cash on delivery sale — order …")` for the order total, update `Retailer.outstanding`, set `deliveredAt` + status + event. Credit orders post no ledger line at delivery (already debited at dispatch).
4. **Record COD collection:** lock order row; require `COD`, `DELIVERED`, and `codCollectedAt IS NULL` → create `Payment` + `LedgerEntry(type PAYMENT, direction CREDIT, refType ORDER, refId order id, note "COD collected — order …")` for the order total, update `Retailer.outstanding` (net zero against step 3), set `codCollectedAt`, append an `OrderEvent`. A second attempt is rejected.
5. **Record payment (admin khata payment):** lock retailer row, create `Payment` + `LedgerEntry(type PAYMENT, direction CREDIT, refType PAYMENT, refId payment id)`, update `Retailer.outstanding`. Overpayment is allowed (negative balance = advance).
6. **Stock adjustment:** append `StockMovement(ADJUSTMENT)`, update `stockQty`, reject if result would be negative.
7. **Order number:** generated inside the order transaction from a `Counter` row (`order-<year>`) incremented under the transaction to avoid duplicates.

## 4. Indexes

- `Product(categoryId, isActive)`, `Product(name)` for search.
- `Order(retailerId, createdAt)`, `Order(status, createdAt)`.
- `LedgerEntry(retailerId, createdAt)`.
- `OtpCode(phone, createdAt)`.
- Unique: `User.phone`, `User.email`, `Retailer.userId`, `Product.sku`, `Order.orderNo`, `DeviceToken.token`.
