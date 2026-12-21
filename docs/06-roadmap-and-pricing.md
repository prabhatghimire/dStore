# Roadmap and Pricing — After the Store MVP

**Rate basis:** NPR 8,000 per development day (same as Proposal v1.0). All prices exclusive of VAT.
Phases are optional and sequential; each can start independently within twelve months at the same rate.

## 1. Phase overview

| Phase | Theme | Adds | Days | Price (NPR) | Time |
| --- | --- | --- | ---: | ---: | --- |
| **1 — Store MVP** | Replace Maha Sasto | Retailer app, admin panel, API, catalog, orders, stock, basic khata, dashboard | 70 | 5,60,000 | 11 weeks |
| **2 — Sell & collect** | Grow order value and reduce leakage | Credit rules & ageing, schemes, returns, delivery app, online payments, sales-rep booking, reports | 56 | 4,48,000 | 9 weeks |
| **3 — Scale & comply** | Multi-branch and statutory | Procurement, multi-warehouse, batch/expiry, route planning, IRD CBMS e-billing, POS, offline-first, ERP integration | 65 | 5,20,000 | 10 weeks |
| **Accounting options** | Replace or retire Swastik, chosen separately | Bridge / Accounting-Lite / Hybrid / full replacement | 14–122 | 1,12,000–9,76,000 | 2–20 weeks |

Cumulative if all of Phase 1–3 are taken: **191 days, NPR 15,28,000**. The Store MVP fits inside the NPR 8,00,000 cheapest-option envelope, leaving **30 days / NPR 2,40,000** uncommitted for any Phase 2 items the client wants first.

## 2. Phase 2 — Sell & collect (56 days)

| Module | What it does | Days |
| --- | --- | ---: |
| Schemes and quantity-break pricing | Tier lists per retailer class, free-goods rules, carton breaks, effective price shown in app | 6 |
| Credit rules and ageing | Auto block at limit, overdue buckets, statement reminders | 5 |
| Returns and claims | Retailer return request, admin approval, stock return movement, credit note | 5 |
| Delivery app + assignment + POD | Delivery agent role, assigned orders, pickup, delivered/partial with photo and signature, COD collection | 14 |
| Online payments | eSewa / Khalti initiation and callback, reconciliation against khata, receipts | 7 |
| Sales-rep order booking | Field staff login, book order for a retailer, beat/coverage view | 7 |
| Advanced reports and export | Sales by day/product/retailer/area, stock ledger, khata ageing, Excel/PDF export | 6 |
| Nepali language and Bikram Sambat dates | UI strings, BS date display on orders and ledger | 3 |
| Push notifications | Order status, approvals, payment receipts via Expo push / FCM | 2 |
| Project management and QA (≈10%) | | 6 |
| **Total** | | **56** |

## 3. Phase 3 — Scale & comply (65 days)

| Module | What it does | Days |
| --- | --- | ---: |
| Supplier and procurement | Purchase orders, goods received, supplier ledger, landed cost | 9 |
| Multi-warehouse | Warehouse master, per-warehouse stock, transfers, branch-wise staff | 6 |
| Batch and expiry | Batch lots, FEFO picking, near-expiry alerts | 7 |
| Route optimisation and delivery slots | Beat planning, capacity slots | 5 |
| IRD CBMS e-billing | Real-time invoice submission, QR, printed invoice layouts | 7 |
| Offline-first hardening | Local cache, queued writes, background sync conflict handling | 6 |
| ERP / accounting integration | Two-way sync with Tally / Swastik replacement or Accounting-Lite | 8 |
| POS counter billing | Walk-in billing screen, receipt printing | 8 |
| Security, load testing and hardening | Penetration checks, rate limits, load test, monitoring | 6 |
| Project management and QA | Included | 3 |
| **Total** | | **65** |

## 4. Accounting track (separate, optional)

Prices from the proposal for replacing Swastik. Recommended path when the client is ready: **Hybrid** (Accounting-Lite inside the platform plus a bridge to Swastik).

| Option | Effort | Price (NPR) | What changes |
| --- | --- | ---: | --- |
| Swastik bridge only | 14 d | 1,12,000 | Master data, outstanding balances and invoices pushed into Swastik as vouchers |
| Accounting-Lite | 40 d | 3,20,000 | Chart of accounts, ledgers, auto-posted sales/purchase/stock entries, trial balance, P&L, balance sheet, VAT registers; journal export to Swastik/Tally; no full statutory suite |
| Hybrid (recommended) | 54 d | 4,32,000 | Accounting-Lite plus bridge; Swastik stays the statutory book until trust is earned |
| Full replacement (Track B) | 122 d | 9,76,000 | Complete accounting, invoicing, VAT/IRD returns, inventory valuation, payroll, basic manufacturing, migration from Swastik |

## 5. Optional add-ons and third-party (client-paid)

| Item | Cost |
| --- | --- |
| Payroll (SSF/CIT, TDS, payslip) | 10 d · NPR 80,000 |
| Fixed assets and depreciation | 6 d · NPR 48,000 |
| Manufacturing / BOM / assembly | 12 d · NPR 96,000 |
| LC and import costing | 6 d · NPR 48,000 |
| Extra training session (half day) | NPR 5,000 |
| Additional product data entry | NPR 15–25 per SKU |
| Retailer web app (Phase 1 feature parity) | 20 d · NPR 1,60,000 fixed; optional support NPR 12,000/month |
| Change requests | NPR 8,000 per development day |
| AMC after 60-day warranty | NPR 30,000/month or 15%/year |
| Cloud hosting, SMS, domain, store accounts, payment gateway fees, IRD-related services | At actuals, in client's accounts |

## 6. Sequencing rule

Do not start Phase 2 delivery or online payments until Phase 1 has run two full order cycles with real retailers. Do not start accounting work until the client has chosen one of the four accounting options in writing. Every phase starts with a one-week discovery refresh and a signed mini-SOW drawn from the tables above.

## 7. What the client gets after Phase 1 (this build)

- Working retailer app on Android and iOS (store-submitted), admin panel deployed, API on client hosting.
- Source code and IP in the client's repository on final payment.
- All accounts owned by the client: hosting, database, stores, SMS, repos.
- Handover pack: this documentation set, environment runbook, admin and retailer user guide, UAT sign-off.
- 60-day warranty on defects against the agreed scope.
