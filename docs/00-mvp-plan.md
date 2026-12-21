# Store MVP — Plan

**Document version:** 1.0 · **Date:** 17 December 2026 · **Basis:** Proposal v1.0, rate NPR 8,000/day

## 1. What the client chose

The client chose the **cheapest route that replaces Maha Sasto now**: build the ordering platform as a custom four-part project — **backend API + admin web panel + React Native app + retailer web app** — covering the store-replacement features only. Everything else (credit rules, schemes, delivery app, online payments, accounting, IRD/VAT) is added later, phase by phase, as the business sees value.

This deliberately drops the ERPNext/ERP-first route. The MVP does one thing well: a retailer can see the catalogue on their phone and place an order that the office handles end to end without re-entering it.

## 2. Scope of the Store MVP (Phase 1)

### In scope

| Area | What is delivered |
| --- | --- |
| **Retailer app** (React Native, Android + iOS) | Account request + phone OTP login, home with categories and featured products, catalogue search, product detail, cart, checkout (COD or credit khata, delivery date request, notes), order list and status timeline, account screen with khata balance and statement |
| **Retailer web app** (Next.js) | Browser version of the retailer flows for counter PCs and tablets: sign in with OTP, catalogue search, product detail, cart, checkout, orders and timeline, khata statement, account editing — against the same API |
| **Admin panel** (Next.js) | Email/password login, dashboard KPIs, order queue with status actions, product and category management, stock adjustments, retailer onboarding and approval, credit limit setting, khata ledger, record payment |
| **Backend** (NestJS + PostgreSQL) | All APIs behind role-based access, validation, stock and balance rules, Prisma schema and migrations, realistic seed data, API reference, automated end-to-end tests |
| **Operations basics** | Environment and secrets setup, local dev scripts, staging + production deployment notes, backups, seed demo accounts |

### Out of scope for Phase 1 (planned later, see `06-roadmap-and-pricing.md`)

Delivery app and delivery assignment, scheme and quantity-break pricing, returns and claims, online payment gateways, sales-rep order booking, advanced reports and Excel export, Bikram Sambat dates and full Nepali UI, offline-first sync, multi-warehouse, batch and expiry, route optimisation, IRD CBMS e-billing, POS counter billing, ERP and accounting integration.

## 3. Why this is the cheapest workable path

| | Store MVP | Option 4 (ERPNext) | Launch package |
| --- | --- | --- | --- |
| Custom code you own | Yes — API, admin, app | Mostly configuration + thin layer | Yes |
| Replaces Maha Sasto ordering | Yes, completely | Yes, after ERP setup | Yes |
| Accounting included | No (added later) | Yes | Partial |
| Delivery effort | 70 days | 100 days | 159 days |
| Indicative price (NPR 8,000/day) | **5,60,000** | 8,00,000 | 12,50,000 |
| Time to live | ~11 weeks | ~12 weeks | 16 weeks |
| Risk | Low — small, standard stack | High — ERP upgrade and framework constraints | Medium — larger scope |
| Later licence cost | None (open-source stack) | None (GPL) | None |

The MVP also fits inside the 100-day / NPR 8,00,000 envelope discussed for the cheapest option: **70 days are used now, 30 days / NPR 2,40,000 stay free for Phase 2 items chosen later.**

## 4. Day estimate

| Workstream | Module | Days |
| --- | --- | ---: |
| Backend + admin | Auth, roles and permissions | 4 |
| | Product and catalog management | 8 |
| | Inventory (single-store stock, adjustments) | 5 |
| | Order management (lifecycle, stock and credit hooks) | 7 |
| | Payments and credit ledger (khata) | 5 |
| | Dashboard and reports (MVP) | 3 |
| | QA, CI/CD, deployment | 4 |
| **Subtotal** | | **36** |
| Mobile app | Onboarding and authentication | 3 |
| | Home, categories and catalog | 4 |
| | Cart and checkout | 5 |
| | Orders and status tracking | 4 |
| | Account and khata statement | 3 |
| | Push token registration | 1 |
| **Subtotal** | | **20** |
| Design | UX/UI design and design tokens (≈20 key screens) | 8 |
| Management | Project management and QA (≈10% of 64 days) | 6 |
| **Total** | | **70** |

**Indicative price:** 70 × NPR 8,000 = **NPR 5,60,000** (exclusive of VAT). Duration: **11 weeks**.

The retailer web app is an optional add-on quoted separately: **20 days · NPR 1,60,000 fixed** (`docs/08-retailer-web-app-proposal.md`), so it is not part of the 70-day MVP total above.

Commercial terms stay as in Proposal v1.0: 40% advance, 30% on UAT, 30% on go-live; 60-day warranty; change requests at NPR 8,000/day; AMC NPR 30,000/month or 15%/year after warranty.

## 5. Milestones (11 weeks)

| Week | Milestone | Deliverable / exit criterion |
| --- | --- | --- |
| 1 | Discovery and design | Requirements signed off, screen list, low-fidelity flows, env access |
| 2 | Design and schema | Design tokens + key screens, Prisma schema reviewed, repo and CI ready |
| 3–4 | Core API | Auth, catalog, retailers, stock, order core with tests passing |
| 4–5 | Admin panel v1 | Login, catalogue CRUD, retailer approval, order queue |
| 5–6 | Retailer app shell | Login/onboarding, home, category browse, product detail against staging API |
| 7–8 | Cart, checkout, orders | End-to-end order placement, admin approval and dispatch, stock deduction |
| 8–9 | Khata and payments | Credit sale on dispatch, ledger, record payment, statement in app |
| 9–10 | Hardening | Dashboard, push token, validation, empty/error states, accessibility pass |
| 10 | UAT | Client checklist walkthrough, bug fixes, sign-off |
| 11 | Launch | Play Store + App Store submissions, production deploy, handover, training |

## 6. Acceptance criteria (UAT)

1. A new retailer can request an account from the app; the admin approves it and sets a credit limit.
2. An approved retailer logs in with phone + OTP, sees categories and products exactly as the admin entered them.
3. Retailer adds multiple products to the cart and places a COD order; it appears in the admin order queue within seconds.
4. Retailer places a credit order within the credit limit; an order above the remaining limit is refused with a clear message.
5. Admin moves an order PLACED → APPROVED → DISPATCHED → DELIVERED; stock reduces once on dispatch; credit ledger is debited once on dispatch.
6. Admin records a khata payment; the retailer's balance updates in the app statement. For a COD order, marking it delivered posts the sale and recording the COD collection nets the balance back to zero.
7. A cancelled or on-hold order does not move stock or khata; resuming it does.
8. Product price/availability changes made in admin are visible in the app after refresh.
9. All list endpoints and the app handle empty, loading and error states without a crash.
10. Automated API test suite passes; staging demo given; handover docs and credentials delivered.

## 7. Team and ways of working

- Team: backend developer (100%), React Native developer (100%), designer (40%), QA (40%), DevOps (20%), project manager (50%) — same model as the proposal.
- Weekly demo every Friday on staging; two-week sprints; one decision-maker on the client side; feedback through one nominated point of contact.
- Work is tracked against `docs/checklists/`; status is summarised weekly.

## 8. Dependencies on the client

| Item | Needed by |
| --- | --- |
| Decision-maker named, kickoff done | Week 1 |
| Product master list, categories, prices and units in our Excel template | Week 2 |
| Retailer list with PAN/VAT and credit limits | Week 3 |
| Store details, logo and brand colours | Week 2 |
| Domain, cloud accounts and Apple/Google developer accounts | Week 5 |
| UAT availability (two-week window) | Week 10 |
