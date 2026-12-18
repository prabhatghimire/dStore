# Checklist — Handover and Operations

## Accounts and access (all owned by the client)

- [ ] Client cloud account with project for API, admin and database
- [ ] Domain and DNS (API and admin subdomains, TLS certificates)
- [ ] GitHub/GitLab organisation and repository in the client's name; both developers added as members
- [ ] Google Play Console and Apple Developer accounts (client), team members invited
- [ ] Expo organisation account owned by the client; EAS project linked
- [ ] SMS gateway account for production OTP
- [ ] Payment gateway accounts (when Phase 2 starts)
- [ ] Credentials handed over through a password manager; no shared plaintext

## Environments and runbook (`docs/runbook.md` to be added at launch)

- [ ] Environment variables documented for API, admin, mobile
- [ ] Deploy procedure (API, admin, migrations)
- [ ] Rollback procedure and who approves it
- [ ] Nightly backup job, retention, and a recorded restore test
- [ ] Log locations and health check URLs
- [ ] Incident contact and response expectation (warranty/AMC terms)

## Documentation pack

- [ ] This repository, with README and all docs, in the client organisation
- [ ] API reference (exported OpenAPI file plus Swagger URL)
- [ ] Admin user guide (approve retailer, add product, process order, record payment, adjust stock)
- [ ] Retailer app quick guide (Nepali and English) for shopkeepers
- [ ] Architecture diagram and data model (from docs/01 and docs/02)
- [ ] UAT results and sign-off attached
- [ ] Open items and Phase 2 backlog agreed in writing

## Data and seed

- [ ] Real product catalogue imported with categories, units, prices, MOQ, opening stock
- [ ] Real retailer list imported with PAN/VAT and credit limits; test shops removed or deactivated
- [ ] Demo accounts disabled or password-changed in production
- [ ] Dev OTP disabled in production (`NODE_ENV=production` verified)

## Training

- [ ] Admin training session (90 minutes) recorded; covers order queue, khata and stock
- [ ] Retailer onboarding call or video for first 10 shops
- [ ] Support channel agreed (phone/WhatsApp, hours, response time)

## Warranty and after-care

- [ ] 60-day warranty start date recorded
- [ ] AMC decision captured (NPR 30,000/month or 15%/year) after warranty
- [ ] Phase 2 wishlist collected from real usage in the first month
- [ ] Final invoice and IP transfer note issued on final payment
