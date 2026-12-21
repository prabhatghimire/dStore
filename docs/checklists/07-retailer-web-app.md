# Checklist — Retailer Web App (`apps/web`)

## Foundation

- [x] Next.js 15 App Router + TypeScript + Tailwind project, `NEXT_PUBLIC_API_URL` from env
- [x] Design tokens in `tailwind.config.ts` matching the mobile app (navy, brand, canvas, ink, muted, success, warn, danger)
- [x] `src/lib/api.ts` with bearer token, 401 handling, friendly errors
- [x] `src/lib/auth.tsx`: session restore on launch, sign in/out, pending/suspended/offline states
- [x] `src/store/CartContext.tsx`: persisted cart, MOQ and stock-aware quantities, server reconciliation
- [x] `src/store/SettingsContext.tsx`: delivery charge, free-delivery threshold, minimum order, store notice
- [x] Shared UI kit (`Button`, `Input`, `Card`, `Notice`, `Modal`, `EmptyState`, `ErrorState`, `LoadingState`, badges, icons)

## Shell and auth

- [x] `AppShell` with sidebar (Home, Catalog, Cart badge, Orders, Khata, Account), mobile drawer, page titles
- [x] Session splash, offline gate with retry, pending-approval and suspended screens
- [x] Sign-in page with welcome panel, phone validation, not-found / pending / suspended messages
- [x] OTP page with resend timer, development code hint, wrong-code error
- [x] Request-account form with validation and confirmation screen
- [x] Sign out from header and account page (with confirmation)

## Catalog and cart

- [x] Home: store notice, search, khata chip, credit summary, category tiles, featured products, loading/empty/error
- [x] Catalog: category chips, debounced search, pagination, empty states, stock sync notices
- [x] Quick order page: exact SKU lookup, MOQ/stock validation, editable list, add all to cart
- [x] Recently viewed strip on Home, persisted per device
- [x] Recent searches remembered on the catalog (chips with remove and clear)
- [x] Product detail: quantity stepper at MOQ, stock notices, line total, add to cart, unavailable state
- [x] Cart: line items, stepper limits, remove, clear, subtotal, delivery estimate, minimum-order and credit warnings
- [x] Save for later: product-page toggle, persisted list in the cart with move-to-cart and remove
- [x] Checkout: COD/credit selection with remaining limit, delivery date chips + date input, notes, totals, place order
- [x] Order placed page with order number and next steps

## Orders, khata and account

- [x] Orders list with status badges, filter chips with counts, pagination, empty states
- [x] Order search by order number (debounced, clearable, empty state)
- [x] Orders CSV export for the current filter/search (quoted cells, dated filename)
- [x] Notifications bell with unread badge, list, mark one/all read, opens the order
- [x] Order detail: items, totals, delivery info, status timeline, payment hint, office-contact card
- [x] Printable invoice page (print styles hide the app shell, itemised totals, office contact)
- [x] Reorder from order detail and Buy again from the orders list (stock/MOQ clamped, unavailable items skipped)
- [x] Khata: balance card, credit available bar, payments received, statement with running balance and load-more
- [x] Account: shop info, activity stats, editable shop name/area/address, session card, help notice
- [x] Office phone setting drives `tel:` links in Call office actions (falls back to a notice when blank)

## Quality

- [x] Web typecheck passes (`pnpm --filter @dstore/web typecheck`)
- [x] Web tests pass (`pnpm --filter @dstore/web test` — api, format, cart, orders)
- [x] Production build passes (`pnpm --filter @dstore/web build`)
- [x] Runtime smoke: all routes return 200 from `next start` on port 3002
- [x] Full flow smoke-tested locally in the browser (sign in with OTP, home, catalog, product, cart, credit checkout, order placed, order detail, orders list, khata, account save, sign out)
- [ ] Full flow verified in a browser against staging API
- [x] 360×640 layout checked (automated browser check: no horizontal overflow on login, home, catalog, product, cart, checkout, orders, khata, account)
- [x] PostHog monitoring: pageviews, identify/reset and core commerce events (no autocapture or session replay)
- [ ] Staging deployment (shop subdomain) and UAT sign-off
