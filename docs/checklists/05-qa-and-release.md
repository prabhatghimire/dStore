# Checklist — QA and Release

## Automated checks (run on every PR)

- [x] API e2e tests green against `dstore_test`
- [x] Admin production build green
- [x] Mobile TypeScript check green
- [x] No secrets or `.env` files in git

## Functional regression script (manual, per release)

1. [ ] Admin approves pending retailer with credit limit
2. [ ] Retailer logs in with phone + OTP on Android
3. [ ] Retailer browses category, searches, opens product, adds to cart (MOQ enforced)
4. [ ] Retailer places COD order with note and delivery date
5. [ ] Admin sees order in Placed tab within 5 seconds
6. [ ] Admin approves → dispatches; stock reduces by ordered qty on product page
7. [ ] Retailer sees Dispatched status and timeline in app
8. [ ] Admin marks delivered and records COD payment; ledger shows payment entry
9. [ ] Retailer places credit order within limit → dispatch → khata balance increases, statement shows credit entry
10. [ ] Retailer tries credit order above remaining limit → blocked with clear message
11. [ ] Admin puts an order on hold and cancels it → stock and khata unchanged
12. [ ] Admin adjusts stock down below threshold → product appears in low-stock dashboard and app shows low/out of stock
13. [ ] Product price change in admin reflects in app after refresh
14. [ ] Pending retailer cannot log in; message tells them to wait for approval
15. [ ] Expired/invalid token signs the app out cleanly

## Device matrix

- [ ] Android 13+ mid-range physical device (360×640 or similar)
- [ ] Android emulator (Pixel)
- [ ] iOS simulator (iPhone SE size and a 6.1" size)
- [ ] Slow network throttling (3G) on Android for catalogue and checkout
- [ ] Airplane mode behaviour on Home, Orders and Checkout

## Security checks

- [ ] Retailer A cannot fetch Retailer B's order or ledger by ID (API test + manual)
- [ ] Retailer cannot call admin endpoints (403)
- [ ] DTO whitelist rejects unknown fields and negative quantities/prices
- [ ] OTP brute-force limited; expired code rejected
- [ ] SQL injection surfaces covered by Prisma; error messages do not leak stack traces in production
- [ ] CORS restricted in staging/production

## Performance and reliability

- [ ] Catalogue list (50 products) loads in < 2 s on 4G
- [ ] Order placement responds in < 1 s p95 on staging
- [ ] Health endpoint monitored; alert on 2 consecutive failures
- [ ] Nightly database backup exists and a restore has been tested
- [ ] Error monitoring (Sentry or equivalent) connected for API and admin (Phase 2 for mobile)

## Release

- [ ] Staging tagged and demoed to the client
- [ ] UAT signed off in writing (email or signed checklist)
- [ ] Production env vars and secrets set
- [ ] Migrations applied via `prisma migrate deploy` before new API starts
- [ ] Admin production build deployed; API health verified
- [ ] Mobile builds submitted to Play Console (internal testing → production) and App Store Connect (TestFlight → review)
- [ ] Rollback steps written and known (previous image tag + forward-only migrations note)
- [ ] Release note sent to the client
