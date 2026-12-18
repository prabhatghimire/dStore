# Checklist — Setup and Repository

## Local prerequisites

- [x] Node.js ≥ 20 (machine has v26)
- [x] pnpm 10 (`corepack`/global)
- [x] PostgreSQL 18 running locally
- [x] Git installed; repository initialised in `dstore-platform/`
- [x] Xcode + iOS simulator available (macOS)
- [x] Android SDK, adb and an emulator/device available
- [x] Watchman installed (Metro file watching)
- [ ] Expo Go installed on a physical test phone (Android and/or iOS)

## Database

- [x] Role `dstore` created with password `dstore`
- [x] Database `dstore_dev` owned by `dstore`
- [x] Database `dstore_test` owned by `dstore`
- [ ] Backup job configured on staging/production (client cloud)
- [ ] Restore drill done on staging (documented in `06-handover-and-ops.md`)

## Repository

- [x] `pnpm-workspace.yaml` covering `apps/*` and `packages/*`
- [x] Root `package.json` scripts: `dev:api`, `dev:admin`, `dev:mobile`, `build:api`, `build:admin`, `typecheck:mobile`, `test:api`, `db:migrate`, `db:seed`
- [x] `.gitignore` excludes `node_modules`, builds, `.env*`, Expo output, native folders
- [x] README with quick-start, seeded logins and documentation index
- [x] `docs/` written: plan, architecture, data model, API plan, admin plan, mobile plan, roadmap, decisions
- [x] `docs/checklists/` written for every workstream
- [ ] Git remote created in the client's account and first push done
- [ ] Branch protection on `main`; PR template referencing checklists

## Environment files

- [x] `apps/api/.env.example` documents `DATABASE_URL`, `JWT_SECRET`, `PORT`, `CORS_ORIGINS`, `NODE_ENV`
- [x] `apps/api/.env` local file present (git-ignored)
- [x] `apps/admin/.env.example` documents `NEXT_PUBLIC_API_URL`
- [x] `apps/mobile/.env.example` documents `EXPO_PUBLIC_API_URL`
- [ ] Staging and production secrets stored in the client's secret manager

## CI/CD

- [ ] CI workflow: install, API tests against Postgres service, admin build, mobile typecheck
- [ ] Container images for API and admin built and pushed
- [ ] Staging auto-deploy from `main`; production deploy on tag with approval
- [ ] EAS build profiles for mobile (development, preview, production)
- [ ] Uptime monitor on `/api/v1/health`
