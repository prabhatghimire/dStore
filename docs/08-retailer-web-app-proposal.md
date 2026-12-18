# Retailer Web App — Add-on Proposal

**Project:** dStore B2B Supply & Distribution Platform  
**Add-on:** Retailer web application, shared-API integration, automated test suite and run guide  
**Prepared for:** [Client Company Name]  
**Prepared by:** [Your Company Name]  
**Date:** 18 December 2026  
**Version:** 1.0  
**Validity:** 30 days from the date of issue

> **CONFIDENTIALITY**  
> This document contains commercial and technical information that is confidential and proprietary. It is submitted for the sole purpose of evaluating the proposed engagement and may not be shared with third parties without written consent.

## 1. Purpose of this add-on

The base MVP already covers the API, the admin panel and the retailer mobile app. Many shopkeepers, however, order from a laptop or desktop in the shop, and some do not want to install an app. This add-on delivers the same retailer journey in a responsive web application at **`web.dstore...`** (or any domain the client chooses).

It is **not a second product**. It uses the same API, the same retailer account, the same catalogue, cart rules, credit limit, khata and orders. A shopkeeper can start an order on the phone and finish it on the web.

## 2. Scope

### 2.1 Retailer web application

- Phone + OTP sign-in, account request/registration, pending and suspended account screens.
- Session handling with expiry, sign-out and protected routes.
- Home page with store notice, search, credit summary, categories and featured products.
- Catalogue with search, category filters, pagination and live stock/MOQ messaging.
- Product detail with price, MRP, stock status, quantity rules and add-to-cart.
- Cart with stock reconciliation, minimum order value, delivery estimate and khata availability.
- Checkout with Cash on Delivery or Khata credit, delivery date, order notes and order confirmation.
- Order list with status filters and counts.
- Order detail with status timeline, payment guidance, items, totals and delivery information.
- Khata statement with outstanding balance, credit limit, pending credit, available credit and ledger history.
- Account page with shop profile, order statistics, editable shop details and sign-out.
- Responsive layouts for desktop, tablet and mobile browsers.
- Clear empty, loading, error and offline/network states.

### 2.2 Automated tests

- Unit tests for money/date formatting, cart reconciliation, stock rules, order timeline and payment copy.
- API client tests for URL building, error normalisation, session handling and 401 behaviour.
- Integration tests against the shared API for sign-in, catalogue, cart-to-order, order history, khata and profile.
- End-to-end browser tests for the main retailer journeys.
- Regression tests for credit-limit, COD, khata, minimum-order and order-status behaviour.
- Test commands documented and runnable from the repository root.

### 2.3 Documentation and handover

- A run-and-test guide covering prerequisites, environment files, database setup, seed data, ports, commands and troubleshooting.
- Updated architecture, roadmap and checklist documents.
- Word exports of the updated documents.
- A short handover walkthrough.

## 3. What is not included

- New backend features. The add-on consumes the existing API; any new business rule is a separate change request.
- Online payment gateway integration (eSewa, Khalti, cards). The current COD/khata flow is retained.
- Native push notifications, SMS provider changes or WhatsApp integration.
- A public marketing website, SEO campaign or content writing.
- Multi-language UI, multi-currency or multi-company support.
- App-store publishing, domain purchase, SSL procurement or hosting procurement.
- Accounting/IRD CBMS integration. Those remain in the later finance track.
- Load testing, penetration testing and formal accessibility certification (practical accessibility checks are included).

## 4. Price

| Item | Amount (NPR) |
|---|---:|
| Retailer web application (Next.js, responsive) | 96,000 |
| Shared-API integration and session/auth flows | 24,000 |
| Automated unit, integration, E2E and regression tests | 28,000 |
| Run guide, documentation, Word exports and handover | 12,000 |
| **Total fixed price** | **1,60,000** |

**Basis:** 20 development days at NPR 8,000 per development day.

### 4.1 Payment schedule

| Milestone | Share | Amount (NPR) |
|---|---:|---:|
| Kick-off and approved scope | 40% | 64,000 |
| Working catalogue, cart and checkout on staging | 30% | 48,000 |
| Orders, khata, account and test suite complete | 20% | 32,000 |
| Handover and acceptance | 10% | 16,000 |
| **Total** | **100%** | **1,60,000** |

Invoices are exclusive of applicable taxes. Third-party costs (domain, hosting, SMS credits) are billed at actuals or paid directly by the client.

## 5. Time

**Delivery time: 4 calendar weeks (20 development days) from kick-off and receipt of the advance.**

| Week | Deliverable |
|---|---|
| Week 1 | Project setup, design system, API client, authentication, registration and account-status screens |
| Week 2 | Home, catalogue, product detail, cart and stock reconciliation |
| Week 3 | Checkout, COD/khata flow, order list, order detail and khata statement |
| Week 4 | Account page, responsive polish, automated tests, documentation, staging verification and handover |

### 5.1 Client dependencies

The timeline assumes:

- The existing API is available on a staging URL.
- Seeded retailer, product, category and khata data are available.
- The client nominates one decision-maker for feedback within two working days.
- The office phone number, store notice and domain/subdomain are provided in Week 1.
- No new backend business rules are introduced during the build.

Delays in feedback or missing content move the delivery date by the same number of days.

## 6. Acceptance criteria

The add-on is accepted when:

1. An approved retailer can sign in, browse the catalogue, add products to the cart and place a COD or credit order.
2. Stock, MOQ, minimum order value and credit-limit rules match the API.
3. The retailer can view order status, order history, khata balance and profile details.
4. Pending and suspended accounts see the correct guidance and cannot place orders.
5. The app is usable at 360 px, tablet and desktop widths.
6. The documented test commands pass, and the run guide is sufficient for a new developer to start the project.
7. The app builds for production and runs against the staging API.

## 7. Assumptions

- The base MVP API and database are already delivered or delivered in parallel.
- The retailer web app is deployed as a separate Next.js application.
- One brand and one language (English) are required.
- The client provides the production domain and hosting, or approves a recommended provider.
- Browser support covers the latest two versions of Chrome, Edge, Safari and Firefox.
- Content such as product images, shop names and notices is supplied by the client.

## 8. Risks and mitigations

| Risk | Mitigation |
|---|---|
| API changes during the web build | Freeze the retailer endpoints for the four-week window; changes are handled as change requests |
| Feedback delays | Weekly demo and a two-working-day feedback SLA |
| Credit/khata rules differ between mobile and web | One shared rule set in the API; web tests assert the same messages and limits |
| Poor shop connectivity | Clear network-error states, retry actions and lightweight pages |
| Scope creep into payments or accounting | Explicit exclusions and a written change-request process |

## 9. Warranty and support

- **30 days of warranty** after acceptance for defects in the delivered scope.
- Fixes for defects are included at no charge during warranty.
- New features, third-party changes and content updates are quoted separately.
- Optional ongoing support: **NPR 12,000 per month** for up to 8 support hours, monitoring checks and minor content updates.

## 10. Why do this now

- Shopkeepers who already use a laptop get the same live prices, stock and khata without installing an app.
- The web app increases order capture during office hours and reduces phone orders.
- The shared API means no duplicate catalogue or credit logic.
- The automated test suite protects the checkout, credit and khata rules as the platform grows into delivery, schemes and accounting.

## 11. Next steps

1. Confirm the scope and fixed price.
2. Provide the staging API URL, seeded accounts and office contact details.
3. Sign this add-on and pay the 40% advance.
4. Kick-off within five working days of confirmation.
5. Weekly demo every Friday; acceptance in Week 4.

---

**Prepared by:** [Your Name]  
**Email:** [email@yourcompany.com]  
**Phone:** [+977-98XXXXXXXX]
