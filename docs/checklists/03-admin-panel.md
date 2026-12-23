# Checklist — Admin Panel (`apps/admin`)

## Foundation

- [x] Next.js (App Router) + TypeScript + Tailwind scaffold
- [x] Design tokens: navy `#12284C`, blue `#1F5FBF`, light `#EEF2F8`, green `#1B8A4B`, amber `#B7791F`, red `#C0392B`
- [x] `lib/api.ts`: base URL from `NEXT_PUBLIC_API_URL`, bearer token, 401 → logout, error normalisation
- [x] Auth context and route guard (redirect to `/login`)
- [x] App shell: sidebar, topbar with pending-orders badge, sign out

## Login

- [x] Email + password form, inline error, loading state
- [x] Redirect to dashboard after login; show demo credentials hint in non-production

## Dashboard

- [x] KPI cards: orders today, pending orders, active retailers, pending approvals, low stock, total outstanding, month sales, delivered this month
- [x] "Needs action" list (PLACED + ON_HOLD) linking to order detail
- [x] Low-stock table and top-products table
- [x] Loading skeletons and error retry

## Orders

- [x] Queue with status tabs and counts, search by order/retailer/phone
- [x] Columns: order no, date, retailer/area, items, payment badge, total, status badge, actions
- [x] Confirm dialogs that explain stock/khata effect for Dispatch, Deliver, Cancel (reason required)
- [x] Order detail: retailer card, items table, totals, notes, delivery date, timeline
- [x] Record COD payment for delivered orders (method, reference, note); hidden once collected
- [x] Refresh row/detail from server after action; double-click protected

## Products

- [x] List with search, category filter, "show inactive", stock badge, featured flag
- [x] New product form with opening stock; edit form without stock field
- [x] Stock adjustment form with note and resulting quantity preview
- [x] Recent stock movements list on edit page
- [x] Soft delete (deactivate) with confirmation

## Categories

- [x] List with product counts, create, edit, sort order, active toggle
- [x] Delete blocked message when active products exist

## Retailers

- [x] Tabs: Pending, Approved, Suspended, All; search
- [x] Approve dialog with credit limit; Suspend with confirmation
- [x] Detail: profile edit, credit limit, outstanding/available, order stats
- [x] Ledger table with running balance; record payment form; payments history
- [x] Create retailer form (walk-in onboarding at the counter)
- [x] Send an in-app notification to a shop from the retailer detail page
- [x] Approving/suspending a shop and recording a khata payment notify that shop's retailer apps automatically

## Settings

- [x] Delivery charge, free-delivery threshold, minimum order value, store notice
- [x] Values reflected in the mobile app after refresh

## Quality

- [x] Loading, empty and error states on every list and detail page
- [x] Keyboard accessible forms and dialogs; visible focus rings
- [x] Money right-aligned, dates formatted `17 Dec 2026, 21:10`
- [x] Works at 1280px and degrades acceptably at 768px
- [x] PostHog monitoring: pageviews and staff identity by id/role (no autocapture or session replay)
- [x] `pnpm --filter @dstore/admin build` passes
- [ ] Smoke test of every route against staging API
