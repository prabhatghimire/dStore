# Run and Test Guide

Everything you need to run the four dStore apps locally and verify them before a release.
Commands are run from the repository root (`dstore-platform/`) unless a section says otherwise.

## 1. What you need

| Tool | Version | Notes |
| --- | --- | --- |
| Node.js | 20 or newer | Built and verified with Node v26.13.1 |
| pnpm | 10.23.0 | `corepack enable` picks up the version pinned in `package.json` |
| PostgreSQL | 18 | Homebrew install: binaries at `/opt/homebrew/opt/postgresql@18/bin/` |
| Expo Go / simulator | latest | Only for running the mobile app on a device, emulator or simulator |
| Xcode / Android Studio | optional | Required for iOS simulator / Android emulator builds |

No Docker is needed for local development.

## 2. Apps and ports

| App | Path | Stack | Local URL |
| --- | --- | --- | --- |
| API | `apps/api` | NestJS 11 + Prisma 6 + PostgreSQL 18 | `http://localhost:4000/api/v1` (Swagger: `/api/docs`) |
| Admin panel | `apps/admin` | Next.js 15 App Router + Tailwind | `http://localhost:3000` |
| Retailer web app | `apps/web` | Next.js 15 App Router + Tailwind | `http://localhost:3002` |
| Retailer mobile app | `apps/mobile` | React Native 0.88 + Expo 58 | Expo dev server (QR code / simulator) |

## 3. First-time setup

```bash
pnpm install
```

Create the database role and databases once (see `docs/checklists/01-setup-and-repo.md` for the full detail):

```bash
/opt/homebrew/opt/postgresql@18/bin/createuser -s dstore
/opt/homebrew/opt/postgresql@18/bin/createdb -O dstore dstore_dev
/opt/homebrew/opt/postgresql@18/bin/createdb -O dstore dstore_test
```

Environment files (each is git-ignored):

```bash
cp apps/api/.env.example apps/api/.env
cp apps/admin/.env.example apps/admin/.env.local
cp apps/mobile/.env.example apps/mobile/.env
# apps/web: optional for local work; the client defaults to http://localhost:4000/api/v1
cp apps/web/.env.example apps/web/.env.local
```

Monitoring is optional and controlled by environment variables:

- `apps/web/.env.local` → `NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN`, `NEXT_PUBLIC_POSTHOG_HOST`
- `apps/mobile/.env` → `EXPO_PUBLIC_POSTHOG_PROJECT_TOKEN`, `EXPO_PUBLIC_POSTHOG_HOST`

Leave the token empty to disable analytics.

`apps/api/.env` needs at least:

```ini
DATABASE_URL=postgresql://dstore:dstore@localhost:5432/dstore_dev?schema=public
TEST_DATABASE_URL=postgresql://dstore:dstore@localhost:5432/dstore_test?schema=public
JWT_SECRET=dev-secret-change-me
PORT=4000
```

Then apply the schema and seed demo data:

```bash
pnpm db:migrate
pnpm db:seed
```

## 4. Run the apps

Use one terminal per app:

```bash
pnpm dev:api      # http://localhost:4000/api/v1
pnpm dev:admin    # http://localhost:3000
pnpm dev:web      # http://localhost:3002
pnpm dev:mobile   # Expo: press a for Android, i for iOS
```

The mobile app must reach the API from the device:

- iOS simulator / web browser: `EXPO_PUBLIC_API_URL=http://localhost:4000/api/v1`
- Android emulator: `http://10.0.2.2:4000/api/v1`
- Physical phone (Expo Go): `http://<your-computer-LAN-IP>:4000/api/v1`

The retailer web app uses `NEXT_PUBLIC_API_URL` and falls back to `http://localhost:4000/api/v1`.

## 5. Seeded logins

| Role | Credentials |
| --- | --- |
| Admin | `admin@dstore.local` / `Admin@12345` |
| Retailer (approved) | phone `9800000001` — OTP `123456` in development |
| Retailer (pending approval) | phone `9800000009` |

In development the OTP is fixed to `123456` and is also returned in the API response, so the sign-in screens can show it.

## 6. Test suites

| Suite | Command | What it covers |
| --- | --- | --- |
| API unit | `pnpm --filter @dstore/api test:unit` | Pure rules: order transitions, stock/serialize helpers, DTO validation, guards |
| API integration | `pnpm --filter @dstore/api test:integration` | Services against `dstore_test` (auth, catalog, orders, khata, retailers, dashboard, settings) |
| API e2e | `pnpm --filter @dstore/api test:e2e` | HTTP contract through Supertest |
| API regression | `pnpm --filter @dstore/api test:regression` | Order lifecycle and financial rules |
| API (all layers) | `pnpm test:api` | Runs the four layers above in order |
| Admin panel | `pnpm test:admin` | API client, formatting helpers |
| Retailer web | `pnpm test:web` | API client, formatting, cart rules, order/khata labels |
| Mobile app | `pnpm test:mobile` | API client, formatting, product helpers, cart |

The integration, e2e and regression suites recreate `dstore_test` schema data through `scripts/test-db.js`; they never touch `dstore_dev`.

Typecheck and production builds:

```bash
pnpm --filter @dstore/api typecheck
pnpm --filter @dstore/mobile typecheck
pnpm typecheck:web
pnpm build:api
pnpm build:admin
pnpm build:web
```

Last verified result: API 57 unit + 81 integration + 26 e2e + 19 regression, admin 27, web 60, mobile 36 tests passing; API, admin and web builds pass; mobile and web typechecks pass.

## 7. Manual smoke test

1. Start the API, admin, web and mobile apps.
2. Admin: sign in, create a category and a product with stock.
3. Web (`http://localhost:3002`): sign in as `9800000001`, browse the catalogue, add items to the cart, place a COD order.
4. Mobile: sign in with the same number and check that the order and khata balance match the web app.
5. Admin: approve and dispatch the order, then mark it delivered and record the COD collection.
6. Web/mobile: the order timeline and khata statement show the new entries.
7. Check the web app at 360×640 in the browser dev tools before release.

## 8. Troubleshooting

| Symptom | Fix |
| --- | --- |
| `ECONNREFUSED` / "Can't reach dStore" | API not running, wrong `NEXT_PUBLIC_API_URL` / `EXPO_PUBLIC_API_URL`, or the phone cannot reach your LAN IP |
| Postgres connection error | `brew services start postgresql@18` (or `pg_ctl -D ... start`), then check the role/database names in `DATABASE_URL` |
| `Port 3000/3002/4000 already in use` | Stop the other process (`lsof -ti tcp:3000 | xargs kill`) or change the port |
| "Your session has expired" | The token is stale after a reseed: sign in again (web clears the session automatically) |
| Cart looks stale after a reseed | The cart is stored locally (`dstore_cart_v1`); open the cart once so it re-syncs against the API, or clear site data |
| Integration tests fail with schema errors | Run `pnpm --filter @dstore/api test:integration` (its test-db script resets `dstore_test`) |
| Expo cannot connect | Start Expo in the same network as the phone and use the LAN IP for the API URL |

## 9. Word exports

The docs are Markdown. Regenerate a Word copy with the proposal template:

```bash
pandoc docs/09-run-and-test-guide.md -f gfm \
  --reference-doc=../Proposal_B2B_Supply_Platform_v1.docx \
  -o docs/word/09-run-and-test-guide.docx
```

(When the template lives elsewhere, pass its full path. The command is the same for every doc.)

## 10. Monitoring (PostHog)

The retailer web, retailer mobile and admin panel clients send product analytics to PostHog when a project token is configured; with an empty token the analytics module is a no-op.

| App | Variables | Where |
| --- | --- | --- |
| Retailer web | `NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN`, `NEXT_PUBLIC_POSTHOG_HOST` | `apps/web/.env.local` |
| Retailer mobile | `EXPO_PUBLIC_POSTHOG_PROJECT_TOKEN`, `EXPO_PUBLIC_POSTHOG_HOST` | `apps/mobile/.env` |
| Admin panel | `NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN`, `NEXT_PUBLIC_POSTHOG_HOST` | `apps/admin/.env.local` |

Default host: `https://us.i.posthog.com`.

What is captured:

- `$pageview` on every web route (retailer web and admin panel) and `screen` events on every mobile route.
- Retailer identity by database id after sign-in (`identify`), reset on sign-out; the admin panel does the same for staff ids and their role.
- Commerce events: `product_viewed`, `cart_item_added`, `order_placed`, `reorder_used`, `quick_order_added`, `saved_item_toggled`.

Privacy defaults: element autocapture and session recording are disabled, and no shop name, owner name, phone number, address or staff name/email is sent. Keep it that way when adding events: put ids, counts and amounts in properties, never customer text. Set the token to an empty value to turn monitoring off for a build.
