# dStore Platform — Store MVP

B2B supply and distribution platform for a Nepali FMCG wholesaler. This repository starts with the **Store MVP**: a Maha Sasto–style ordering experience built as four apps around one API, with the remaining modules (credit rules, delivery, schemes, accounting) added phase by phase.

| App | Stack | Path | Purpose |
| --- | --- | --- | --- |
| API | NestJS + Prisma + PostgreSQL | `apps/api` | Auth, catalog, orders, stock, khata ledger, payments, dashboard |
| Admin panel | Next.js (App Router) + Tailwind | `apps/admin` | Product/category management, order queue, retailer approvals, khata & payments |
| Retailer app | React Native (Expo) + TypeScript | `apps/mobile` | Android + iOS shop app: catalog, cart, checkout, orders, khata |
| Retailer web app | Next.js (App Router) + Tailwind | `apps/web` | Browser version of the shop app for desktop counters and tablets |

## Quick start

```bash
pnpm install
cp apps/api/.env.example apps/api/.env            # DATABASE_URL, JWT_SECRET (+ Postgres role/db created first)
cp apps/admin/.env.example apps/admin/.env.local  # NEXT_PUBLIC_API_URL
cp apps/mobile/.env.example apps/mobile/.env      # EXPO_PUBLIC_API_URL (use LAN IP or 10.0.2.2 on Android emulator)
cp apps/web/.env.example apps/web/.env.local     # optional: NEXT_PUBLIC_API_URL (defaults to localhost:4000)
pnpm db:migrate                                    # applies migrations to dstore_dev
pnpm db:seed                                       # admin user + demo catalog, retailers, orders
pnpm dev:api                                       # http://localhost:4000/api/v1  (docs: /api/docs)
pnpm dev:admin                                     # http://localhost:3000
pnpm dev:web                                       # http://localhost:3002
pnpm dev:mobile                                    # Expo — press a (Android) / i (iOS)
```

Run the API and each client in separate terminals. The full run and test guide is [`docs/09-run-and-test-guide.md`](docs/09-run-and-test-guide.md). The local database role and databases (`dstore` / `dstore_dev` / `dstore_test`) are described in [`docs/checklists/01-setup-and-repo.md`](docs/checklists/01-setup-and-repo.md).

Seeded logins:

| Role | Credentials |
| --- | --- |
| Admin | `admin@dstore.local` / `Admin@12345` |
| Retailer (approved) | phone `9800000001`, OTP `123456` (dev mode returns the OTP in the response) |
| Retailer (pending approval) | phone `9800000009` |

## Documentation

Everything is in [`docs/`](docs/):

- [`docs/00-mvp-plan.md`](docs/00-mvp-plan.md) — chosen approach, scope, estimate, milestones, acceptance criteria
- [`docs/01-architecture.md`](docs/01-architecture.md) — system design, modules, security, environments, deployment
- [`docs/02-data-model.md`](docs/02-data-model.md) — entities, rules for stock and khata balances
- [`docs/03-api-plan.md`](docs/03-api-plan.md) — endpoint catalogue and behaviour
- [`docs/04-admin-panel-plan.md`](docs/04-admin-panel-plan.md) — screens, states and components
- [`docs/05-mobile-app-plan.md`](docs/05-mobile-app-plan.md) — screens, flows and UX rules
- [`docs/06-roadmap-and-pricing.md`](docs/06-roadmap-and-pricing.md) — phase 2/3 and later modules with day estimates
- [`docs/07-decisions-log.md`](docs/07-decisions-log.md) — decisions taken and why
- [`docs/08-retailer-web-app-proposal.md`](docs/08-retailer-web-app-proposal.md) — retailer web app add-on proposal and pricing
- [`docs/09-run-and-test-guide.md`](docs/09-run-and-test-guide.md) — how to run and test every app locally
- [`docs/checklists/`](docs/checklists/) — master checklist plus per-workstream build, QA, release and handover checklists
- [`docs/word/`](docs/word/) — Word (`.docx`) exports of every doc and checklist, styled with the proposal template (regenerate: `pandoc <file>.md -f gfm --reference-doc=<proposal>.docx -o docs/word/<name>.docx`)

## Working agreement

- Every feature starts from a checked item in a checklist; tick it in the same commit.
- Every API change updates `docs/03-api-plan.md` and the module tests.
- Every phase ends with a demo on staging, the QA checklist, and written sign-off.
- Commercial rate: **NPR 8,000 per development day**; day counts are tracked in `docs/06-roadmap-and-pricing.md`.
