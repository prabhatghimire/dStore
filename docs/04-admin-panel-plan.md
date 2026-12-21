# Admin Panel — Plan

**App:** `apps/admin` · **Stack:** Next.js App Router, TypeScript, Tailwind CSS

**Related:** the retailer web app (`apps/web`, `docs/08`) reuses this shell and layout language for the shop side. It is a separate client with its own navigation and auth gates.

The admin panel is where the wholesaler's office runs the day. It has to be fast on a counter PC, readable at a glance, and safe against accidental double-clicks on orders.

## 1. Information architecture

```
/login
/                      Dashboard
/orders                Order queue (filters: status, search)
/orders/[id]           Order detail + actions + timeline
/products              Product list (search, category filter, active toggle)
/products/new          Create product
/products/[id]         Edit product + stock adjustment + movements
/categories            Categories list + inline create/edit
/retailers             Retailer list (status tabs)
/retailers/[id]        Retailer detail: profile, credit limit, ledger, payments
/settings              Store settings (delivery charge, thresholds, notice)
```

All routes except `/login` are wrapped in the app shell: navy sidebar (Dashboard, Orders, Products, Categories, Retailers, Settings), top bar with pending-orders badge and admin name, sign-out.

## 2. Screens

### 2.1 Login
Email + password, error states, loading. Stores the JWT in an http-only-less cookie/localStorage suited to the Next client setup (documented choice: `localStorage` for the MVP with 12-hour expiry; http-only cookie upgrade noted for Phase 2).

### 2.2 Dashboard
Eight KPI cards: orders today, pending orders, active retailers, pending approvals, low stock, total khata outstanding, sales this month, delivered this month. Below: "Orders needing action" (PLACED + ON_HOLD), low-stock table, top products this month. Each KPI links to the filtered list.

### 2.3 Order queue
Status tabs with counts (All, Placed, Approved, On hold, Dispatched, Delivered, Cancelled). Table columns: order no, date/time, retailer (shop + area), items summary, payment badge (COD/CREDIT), total, status badge, quick actions.
Quick actions: Approve, Hold, Dispatch, Deliver, Cancel — each asks for confirmation; destructive/irreversible ones explain the stock/khata effect first. Row click opens detail.

### 2.4 Order detail
Header: order no, status, payment method, placed time. Retailer card (shop, phone, area, outstanding / credit limit). Items table (product, unit, qty, rate, total). Totals block (subtotal, delivery, total). Notes and requested delivery date. Timeline of events (who, when, note). Action bar with allowed next steps only, and a "Record COD payment" button for delivered COD orders that are not yet collected.

### 2.5 Products
Search + category filter + "Show inactive" switch. Table: name, SKU, category, unit, price, stock (red badge at/below threshold), MOQ, featured, active. Button "New product".
Form sections: basics (name, SKU, category, brand, description), pricing (unit, price, MRP, MOQ), stock (opening stock on create; adjustment with note on edit), visibility (image URL, featured, active).
Stock adjustment is a separate small form so price edits can never silently move stock.

### 2.6 Categories
Simple table with sort order, product count, active toggle and inline add/edit form.

### 2.7 Retailers
Status tabs (Pending, Approved, Suspended, All). Table: shop, owner, phone, area, credit limit, outstanding, orders, status, joined.
Pending tab has Approve action with optional credit limit. Detail page shows profile form, credit limit form, khata ledger table with running balance, record-payment form (amount, method, reference, note), payments history.

### 2.8 Settings
Delivery charge, free-delivery threshold, minimum order value, store notice. Save per field with confirmation.

## 3. Components

- `AppShell`, `Sidebar`, `Topbar`, `PageHeader`
- `DataTable` (sortable, loading skeleton, empty state, error retry)
- `StatusBadge`, `PaymentBadge`, `StockBadge`
- `KpiCard`, `ConfirmDialog`, `Toast`, `Modal`
- `LedgerTable`, `OrderTimeline`, `ProductForm`, `RetailerForm`, `PaymentForm`

## 4. States and UX rules

- Every list has loading (skeleton), empty (explain what to do next) and error (retry) states.
- Buttons disable while a request is in flight; order actions refresh the row from the server response.
- Money right-aligned, tabular figures; dates shown as `17 Dec 2026, 21:10`.
- Destructive actions (cancel order, deactivate product) require confirmation; cancel requires a reason.
- Mobile-width admin is usable but the design target is ≥1280px desktop.

## 5. API client

Single `lib/api.ts` wrapper around `fetch` with base URL from `NEXT_PUBLIC_API_URL`, bearer token injection, 401 → redirect to login, typed response helpers. Each feature has its own typed functions in `lib/<feature>.ts`.

## 6. Definition of done

- All routes in §1 exist and are reachable from the sidebar.
- Every action in §2 calls the API and surfaces success/error.
- `pnpm --filter @dstore/admin build` passes with no type errors.
- Auth guard redirects unauthenticated users to `/login`.
- Admin checklist in `docs/checklists/03-admin-panel.md` is ticked.
