# Test Report — admin management pass

Date: 2026-12-20
Environment: Windows, Node 24.22.0, npm, Vite 8.1.7. **PHP is not installed on this machine.**

## Commands run and results

| Check | Command | Result |
|---|---|---|
| TypeScript | `npx tsc --noEmit` | Pass — no errors |
| Production build | `npm run build` | Pass — client + SSR built; route tree regenerated with new admin routes (`rx`, `shipments`, `refunds`, `audit`) |
| Unit tests | `npm test -- --run` | Pass — 4 test files, 16 tests |
| RBAC static check | `C:\Python315\python.exe scripts\_check_rbac.py` | `require_admin()` 34, `require_permission()` 55, `audit_log()` 39; only `/admin/me`, `/admin/team` GET and team item lack a permission slug (intentional: identity / `require_owner()`) |

### Unit tests (all passing)
- `src/test/admin-panel.test.tsx` — 3 tests
  - redirects unauthenticated users from `/admin/dashboard` to login
  - renders orders page with colour-coded statuses and filter buttons
  - renders products and users admin pages from the API
- `src/test/app-routing.test.tsx` — 2 tests
- `src/test/cart-duplicate.test.tsx` — 8 tests
- `src/test/checkout-bank.test.tsx` — 3 tests

## What was verified
- Type safety of all new/changed frontend code and admin types.
- Build tree includes new route chunks (`rx`, `shipments`, `refunds`, `audit`, `products`, `dashboard`, `orders`).
- Existing storefront tests unaffected.
- RBAC coverage by static scan (every admin route calls `require_admin()`; all mutating routes call `audit_log()`).

## What was NOT verified
- **PHP runtime execution** — no PHP binary locally. `public/api/index.php` was not executed against a database; syntax was reviewed manually and by editor diagnostics only. New/changed routes, SQL placeholders, and JSON responses must be smoke-tested on the Hostinger host after deploy.
- **Live DB integration** — no end-to-end call of the new endpoints (`/api/admin/dashboard`, `rx`, `shipments`, `refunds`, `reconciliations`, `audit`, `orders/export`) against MariaDB.
- **Browser E2E** — no Playwright run; admin pages verified via unit tests and build only.
- New admin pages (`rx`, `shipments`, `refunds`, `audit`) have no dedicated unit tests yet.

## Recommended post-deploy smoke test
1. Login as owner; confirm `/api/admin/me` returns `role` and `permissions`.
2. `GET /api/admin/dashboard` — metrics object.
3. Create a test order with an Rx product → confirm `rx_cases` row; decide it via `/api/admin/rx/<id>`.
4. Add a shipment, mark delivered; delete.
5. Record refund (partial, then over-total to confirm rejection); reconcile a bank transfer.
6. Save a product with all new fields; verify variants re-inserted.
7. Check `/api/admin/audit` shows the actions above.
8. Login as a non-owner role and confirm 403 on routes outside its permissions.
