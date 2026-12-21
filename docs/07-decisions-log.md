# Decisions Log

One line per decision; append-only. Anything that changes scope, stack or money needs an entry here before the code changes.

| # | Date | Decision | Why | Alternatives rejected |
| --- | --- | --- | --- | --- |
| D-01 | 2026-12-17 | Client chose the **Lean custom MVP** (store replacement first) over ERPNext/Option 4 | Cheapest route to replace Maha Sasto; one standard codebase to own; later modules can be added on the same API without licence lock-in | ERPNext + Nepal Compliance (heavier, less flexible external UI); Launch package (larger scope than needed now) |
| D-02 | 2026-12-17 | Phase 1 scope frozen to catalog, orders, stock, basic khata, dashboard, retailer app | Anything else delays the store going live | Including delivery/schemes/online payments now |
| D-03 | 2026-12-17 | Stack: NestJS + Prisma + PostgreSQL 18; Next.js + Tailwind; React Native (Expo) + TypeScript | Matches proposal architecture, all open-source, one language across the stack | FastAPI (proposal-said NestJS), Flutter (app team is RN) |
| D-04 | 2026-12-17 | Retailer auth is phone + OTP; admin auth is email + password | Shopkeepers do not remember passwords or use email; admin runs on a desktop | Password login for retailers |
| D-05 | 2026-12-17 | OTP code is fixed `123456` in dev and returned in the API response only when `NODE_ENV !== production` | Lets the app and tests work before an SMS gateway is bought; clearly gated to non-production | Random OTP sent by a paid gateway during the MVP |
| D-06 | 2026-12-17 | Stock is deducted and credit is posted at **DISPATCHED**, not at order placement | Matches warehouse reality (packing failure cancels without reversal) and avoids holding stock for unapproved orders | Deducting at PLACED (needs reversal everywhere), at DELIVERED (stock lies during transit) |
| D-07 | 2026-12-17 | Cancel is only allowed before dispatch in the MVP | Nothing has moved yet, so no reversal logic or two-step refund is needed | Post-dispatch cancellation with restock + ledger reversal (Phase 2) |
| D-08 | 2026-12-17 | Khata is an append-only ledger with cached `Retailer.outstanding` written in the same transaction | Simple, auditable, fast reads; balance drift is prevented by the transaction | Computing balance from scratch on every read (slower, harder to show running balance) |
| D-09 | 2026-12-17 | Product name/unit/price are snapshotted on order items | Historic orders must not change when the catalogue is edited | Reading current product data for old orders |
| D-10 | 2026-12-17 | COD orders do not use the credit ledger at placement; recording a collection posts a PAYMENT entry | Keeps one retailer-facing statement (cash and credit) without pretending COD is credit | Separate cash-receipts module (more screens, more work for Phase 1) |
| D-11 | 2026-12-17 | Phase 1 estimate: 70 days · NPR 5,60,000 · 11 weeks | Subset of proposal Ph1 + app scope; fits inside the 100-day / NPR 8,00,000 envelope, leaving 30 days for Phase 2 | Quoting the full Launch package |
| D-12 | 2026-12-17 | No Docker requirement for local dev; PostgreSQL from Homebrew, `.env` per app | Docker is not installed on the current dev machine and the stack does not need it locally; containers are still produced for staging/production | Docker-compose-only workflow |
| D-13 | 2026-12-17 | Admin token stored in `localStorage` for the MVP with a 12-hour expiry | Simplest with the current Next client setup; the API is stateless | http-only cookie session (revisit in hardening) |
| D-14 | 2026-12-17 | Checklists are markdown files in `docs/checklists/`, ticked in the same commit as the work | Single source of truth for progress, reviewable in git diffs | External tracker only |
| D-15 | 2026-12-17 | COD sales hit the khata at **DELIVERED**: marking a COD order delivered posts a `CREDIT` / `DEBIT` ledger line (`refType ORDER`, `refId` order id, note "Cash on delivery sale — order …") for the order total; recording the COD collection posts the matching `PAYMENT` / `CREDIT` line (`refType ORDER`, `refId` order id, note "COD collected — order …") for the same total, so the two net to zero. Collection is single-shot, guarded by an order row lock plus `Order.codCollectedAt`. Supersedes the accounting part of D-10 | Leaves an auditable receivable between delivery and cash collection, and the shop statement shows both the sale and the cash receipt as separate lines instead of a payment with no matching sale | Payment-only entry with no sale line (D-10: balance goes negative, statement does not tell the full story); treating COD as credit at dispatch (wrong liability while goods are in transit) |
| D-16 | 2026-12-17 | Credit orders that are placed but not yet dispatched (`PLACED`, `ON_HOLD`, `APPROVED`) count as `pendingCredit` against the retailer's credit limit. Available credit is `creditLimit − outstanding − pendingCredit`, computed the same way in `POST /orders`, `GET /me/khata` and the admin statement. `GET /me/profile` / admin retailer `availableCredit` remains `creditLimit − outstanding` | The khata debit is only posted at dispatch (D-06), so without this a shop could place several credit orders that together exceed its limit before any of them ships | Checking `outstanding` only (over-exposure window); debiting at placement (rejected in D-06) |
| D-17 | 2026-12-21 | Retailer web app is a separate Next.js App Router app (`apps/web`) that reuses the retailer API contract, UI kit and cart/settings stores rather than a shared cross-platform codebase | Shopkeepers with a counter PC or tablet get the same flows; the mobile app stays simple and the web app can evolve independently | One React Native codebase for both (weak desktop UX, more risk to the mobile app) |
| D-18 | 2026-12-21 | Retailer web app is priced as a fixed add-on: NPR 1,60,000 (20 development days × NPR 8,000), 4 calendar weeks, 40/30/20/10 payment, 30-day warranty, optional support NPR 12,000/month | Keeps the 70-day MVP envelope untouched and makes the web add-on easy to approve separately | Folding it into the MVP total (would change the agreed Phase 1 price) |
| D-19 | 2026-12-21 | PostHog is the product analytics tool for the retailer web and mobile clients: opt-in through env tokens, identify shops by database id only, and disable autocapture and session recording | Understand which flows shopkeepers actually use without collecting personal or shop data; the admin panel stays unmonitored | Google Analytics (more PII by default); full autocapture (risk of capturing phones and addresses) |

## Open questions (owner: client)

| # | Question | Needed by |
| --- | --- | --- |
| Q-01 | Legal entity / brand name for the Android package id and iOS bundle id (`com.<brand>.retailer`) | Week 3 |
| Q-02 | Production cloud account and domain | Week 5 |
| Q-03 | SMS gateway provider for production OTP (Sparrow / eSewa SMS / other) | Before launch |
| Q-04 | Which product images will be supplied, and who takes photos of missing SKUs | Week 4 |
| Q-05 | Confirm MRP/price list and credit limits per retailer for seed import | Week 3 |
| Q-06 | Which Phase 2 items to start first from the uncommitted 30-day budget | After Phase 1 UAT |
| Q-07 | Office order/accounts phone number shown behind "Call office" in the retailer app (app currently opens the dialler with no number pre-filled) | Before UAT |
