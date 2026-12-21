# Master Checklist — Store MVP

Tick items in the same commit as the work. A phase is done only when all its gate items are ticked and signed.

## Gate 0 — Planning (done before coding)

- [x] Client confirmed the Lean custom MVP route (docs/07-decisions-log.md D-01)
- [x] Scope frozen: catalog, orders, stock, basic khata, dashboard, retailer app (D-02)
- [x] Stack confirmed: NestJS + Prisma + PostgreSQL, Next.js, React Native (Expo) (D-03)
- [x] Day estimate and milestone plan written (docs/00-mvp-plan.md)
- [x] Data model, API plan, admin plan, mobile plan written (docs/01–05)
- [x] Roadmap and pricing for later phases written (docs/06)
- [x] Decisions log and open questions opened (docs/07)
- [x] Checklists created for every workstream

## Gate 1 — Foundations

- [x] Monorepo, pnpm workspace, root scripts, `.gitignore`, git repository
- [x] Local PostgreSQL role `dstore` and databases `dstore_dev`, `dstore_test`
- [x] Backend scaffold: env, Prisma schema, migration, seed
- [x] Admin panel scaffold: Next.js + Tailwind + API client + auth shell
- [x] Mobile app scaffold: Expo + TypeScript + API client + auth/cart contexts
- [x] README quick-start verified

## Gate 2 — Backend API

- [x] Auth (admin login, OTP request/verify, register, me, device token)
- [x] Catalog (categories, products, search, featured, stock adjust, movements)
- [x] Retailers (list, create, approve, suspend, profile, credit limit)
- [x] Orders (place, list, detail, status transitions, side effects)
- [x] Khata (ledger, balance, record payment, statement)
- [x] Dashboard aggregates
- [x] Automated end-to-end tests passing
- [x] Swagger available in non-production

## Gate 3 — Admin Panel

- [x] Login and auth guard
- [x] Dashboard with KPIs and lists
- [x] Order queue + order detail + actions
- [x] Products + stock adjustment
- [x] Categories
- [x] Retailers, approvals, ledger, payments
- [x] Settings
- [x] Production build passes

## Gate 4 — Retailer App

- [x] Welcome, request account, sign in, OTP
- [x] Home, categories, search, product detail
- [x] Cart and checkout (COD + credit)
- [x] Orders list, order detail, timeline
- [x] Khata statement
- [x] Account and sign out
- [x] Push token registration stub
- [x] Mobile typecheck passes (`pnpm --filter @dstore/mobile typecheck`)
- [ ] Full flow verified on device/emulator against staging API

## Gate 4b — Retailer Web App

- [x] Next.js scaffold with shared design tokens and API client
- [x] Sign in, OTP, request account, pending/suspended/offline gates
- [x] Home, catalog, product detail, cart, checkout
- [x] Orders list, order detail, order placed
- [x] Khata statement and account editing
- [x] Web typecheck, tests and production build pass
- [ ] Full flow verified in a browser against staging API
- [ ] 360×640 layout checked before release

## Gate 5 — UAT and launch

- [ ] Client UAT walkthrough against acceptance criteria in docs/00-mvp-plan.md §6
- [ ] UAT issues fixed and re-tested
- [ ] Staging demo signed off
- [ ] Production deploy (API, admin, database, backups)
- [ ] Play Store and App Store submission
- [ ] Training session delivered
- [ ] Handover pack and credentials delivered

## Gate 6 — Later phases (not in this build)

- [ ] Phase 2 items selected from the uncommitted 30-day budget (docs/06)
- [ ] Accounting option chosen in writing (bridge / Lite / hybrid / full)
- [ ] Phase 2 mini-SOW signed
