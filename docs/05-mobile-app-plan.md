# Retailer Mobile App — Plan

**App:** `apps/mobile` · **Stack:** React Native (Expo), TypeScript · **Platforms:** Android and iOS

**Web counterpart:** the same shop flows ship as a Next.js retailer web app in `apps/web` (`docs/08`). Copy and behaviour stay aligned between the two clients.

The app replaces what a shopkeeper does on the Maha Sasto app: open the phone, see the catalogue with prices, fill a basket, send the order, and know what they owe. It must stay usable on a mid-range Android phone on a 3G connection.

## 1. Navigation map

```
Not signed in
  Welcome → Request account      (pending approval screen after submit)
          → Sign in (phone) → OTP

Signed in (retailer, APPROVED) — bottom tabs (in tab-bar order)
  Home        Categories, featured products, search entry, store notice
  Orders      My orders (search, filter chips, buy again) → Order detail + status timeline
  Cart        (tab badge with item count) → Checkout → Order placed
  Khata       Balance, credit limit, pending credit, statement, payments received
  Account     Shop profile, edit address/area, order stats, sign out
```

Each tab has its own stack so the order detail, product detail and checkout screens can be opened from any tab without losing the user's place. An "Order placed" screen replaces the checkout screen and hides the back button so a placed order cannot be resubmitted by accident.

## 2. Screens

| # | Screen | Contents |
| --- | --- | --- |
| 1 | Welcome | Brand block, two buttons: Sign in, Request account; pending-approval help text |
| 2 | Request account | Phone, owner name, shop name, address, area → submits, shows "We will call you" state |
| 3 | Sign in | Phone input (10-digit validation), Continue |
| 4 | OTP | 6-digit code input, resend timer, dev hint when API returns `devCode` |
| 5 | Home | Store notice banner, search box, quick-order entry, buy-again strip, category tiles, recently-viewed strip, featured product list, low-stock/credit hints |
| 6 | Category / Search | Product list with category chips and recent-search chips; product card: image/placeholder, name, brand, unit, price, stock state, Add button |
| 7 | Product detail | Image, name, brand, unit, MOQ, price, description, quantity stepper (min = MOQ), Add to cart |
| 8 | Cart | Line items (qty stepper, remove), subtotal, delivery charge estimate, credit-limit warning for CREDIT, Checkout button, saved-for-later list with move-to-cart |
| 9 | Checkout | Payment method selector (COD always; Credit khata only when limit available, shows remaining limit), requested delivery date (chips: Today / Tomorrow / pick), notes, totals, Place order |
| 10 | Order placed | Success state with order number and buttons: View order, Continue shopping |
| 11 | Orders | List with status badges and filter chips; pull to refresh |
| 12 | Order detail | Items, totals, delivery info, timeline (Placed → Approved → Dispatched → Delivered), cancel hint (call office), reorder items back to cart |
| 13 | Khata | Balance card (outstanding, credit limit, pending credit on open credit orders), credit-available bar, payments received, statement list (credit/debit with running balance), load older entries |
| 14 | Account | Shop details, editable address/area, phone, PAN/VAT, sign out |
| 15 | Quick order | Product code + quantity lookup, editable list of lines, add all to cart |
| 16 | Notifications | Order status updates, unread badge, mark one/all read, opens the order |
| 17 | Status screens | Pending approval, suspended, offline/error, empty states |

## 3. Design tokens

- Colours: navy `#12284C` (primary), blue `#1F5FBF` (accent/action), light `#EEF2F8` (surfaces), green `#1B8A4B` (success/in stock), amber `#B7791F` (low stock/hold), red `#C0392B` (danger/out of stock), ink `#1B2430`, grey `#6B7280`.
- Type scale: title 22/28 bold, section 16/22 bold, body 14/20, caption 12/16.
- Spacing 4-pt grid; touch targets ≥ 44pt; corner radius 12 for cards, 10 for buttons.
- Currency `NPR 1,250` with thousands separators; dates `17 Dec 2026`.

## 4. Data and state

- `src/api/client.ts` — fetch wrapper with base URL from `EXPO_PUBLIC_API_URL`, token from SecureStore (or AsyncStorage fallback on web), 401 handler that signs out.
- `src/api/*.ts` — typed functions per domain (`auth`, `catalog`, `orders`, `khata`).
- `src/store/AuthContext.tsx` — session state, token persistence, `me` refresh.
- `src/store/CartContext.tsx` — cart lines persisted in AsyncStorage; quantity changes respect MOQ and stock; cleared on order success and sign-out.
- Pull-to-refresh on every list; optimistic cart updates; order placement is never optimistic (wait for server, disable button while in flight).
- Error surfaces are human: "You can order up to 12 more cartons on credit (limit NPR 15,000)" rather than raw API messages.

## 5. Platform notes

- Expo managed workflow; EAS build profiles for development, preview, production (Android + iOS).
- `expo-secure-store` for the JWT, `@react-native-async-storage/async-storage` for cart and onboarding flags.
- Push: `expo-notifications` token obtained after login and posted to `/auth/device-token`; sending is enabled in Phase 2.
- Android package `com.dstore.retailer` and iOS bundle id are placeholders until the client's legal name is confirmed.
- App icons, splash and store listing assets are generated from the client logo in the design task.

## 6. MVP quality bar

- Works on a 360×640 Android screen without horizontal scroll or clipped buttons.
- Handles no-network and slow-network states with retry.
- No crash on empty catalogue, single-item cart, pending retailer, or expired token.
- `pnpm --filter @dstore/mobile typecheck` passes; app launches on Expo Go or a dev build and completes the full UAT flow.

## 7. Definition of done

Screens 1–15 implemented against the staging API; checkout → admin dispatch → khata balance → statement verified end to end on a physical Android device and an iOS simulator; checklist in `docs/checklists/04-mobile-app.md` ticked.
