# Checklist — Retailer Mobile App (`apps/mobile`)

## Foundation

- [x] Expo + TypeScript project, `EXPO_PUBLIC_API_URL` from env
- [x] Design tokens in `src/theme.ts` matching the plan
- [x] `src/api/client.ts` with bearer token, 401 handling, friendly errors
- [x] `AuthContext`: token + profile in SecureStore, restore on launch, sign in/out
- [x] `CartContext`: persisted cart, MOQ and stock-aware quantity steppers
- [x] Bottom tabs: Home, Orders, Cart (badge), Khata, Account

## Onboarding and auth

- [x] Welcome screen with Sign in / Request account
- [x] Request account form with validation and pending confirmation screen
- [x] Sign in with 10-digit phone validation and clear not-found / pending / suspended messages
- [x] OTP screen with resend timer, dev-code hint in development, wrong-code error
- [x] Pending-approval and suspended status screens
- [x] Sign out clears token, profile and cart

## Catalog and cart

- [x] Home: store notice, search, category tiles, featured products, loading/empty/error
- [x] Category and search list with category chips, pull to refresh
- [x] Recent searches remembered on the catalog (chips with remove and clear)
- [x] Product detail with quantity stepper starting at MOQ, Add to cart, out-of-stock state
- [x] Cart: line items, stepper limits, remove, subtotal, delivery estimate, credit-limit warning
- [x] Save for later: heart on product detail, persisted list in the cart with move-to-cart and remove
- [x] Quick order: product code + quantity lookup, editable list, add all to cart
- [x] Home buy-again strip from the latest order with one-tap add
- [x] Recently viewed strip on Home, persisted per device
- [x] PostHog monitoring: screen views, identify/reset and core commerce events (no autocapture or session replay)
- [x] Checkout: COD and credit selection with remaining-limit text, delivery date chips, notes, totals, Place order
- [x] Order placed screen with order number and continue shopping
- [x] Cart badge and persistence across app restarts

## Orders and khata

- [x] Orders list with status badges, filter chips, pull to refresh
- [x] Order search by order number (debounced, clearable, empty state)
- [x] Notifications bell with unread badge, list, mark one/all read, opens the order
- [x] Order detail: items, totals, delivery info, status timeline
- [x] Reorder from order detail: items go back to the cart clamped to current stock/MOQ, unavailable items skipped
- [x] Buy again from the orders list (shares the reorder hook and stock checks)
- [x] Khata: balance card, credit limit bar, statement list, empty state
- [x] Account: shop info, editable address/area, PAN/VAT read-only, app version
- [x] Office phone setting drives the Call office dialler (falls back to a notice when blank)

## Platform and quality

- [x] Android and iOS safe areas, status bar, keyboard handling on forms
- [ ] Works at 360×640 without clipping; touch targets ≥ 44pt
- [x] No-network and expired-token handling with retry/sign-out
- [x] Push token registration after login (stub) and after logout removal on server (Phase 2)
- [x] Typecheck passes (`pnpm --filter @dstore/mobile typecheck`)
- [ ] Full flow walked on Android device/emulator and iOS simulator
- [ ] Store assets: icon, splash, screenshots, description, privacy policy link
- [ ] EAS build + submission to Play Console and App Store Connect (client accounts)
