# Admin Panel — Audit

Date: 2026-12-20
Scope: `public/api/index.php` (production API on Hostinger/LiteSpeed + MariaDB) and `src/routes/admin/*` (TanStack Start admin UI).

## 1. What existed before this pass

### Backend (`public/api/index.php`)
- Single admin account model (`admins` table, `admin`/`admin` bootstrap), salted SHA-256 password hashes.
- Session tokens: `admin_sessions` + JWT in HttpOnly cookie + `x-admin-token` header, 30-minute idle slide, 24-hour absolute cap. **No lockout, no login-attempt recording.**
- Admin endpoints: `login`, `me`, `heartbeat`, `account`, `orders` (list/detail/PATCH/DELETE), `products` (list/upsert/delete), `accessories` (list/upsert/delete), `users` (list/create/PATCH/DELETE), `team` (owner-only), `posts`, `faqs`, `reviews`, `brands`, `coupons`, `leads`, `settings`.
- **No roles/RBAC.** Any signed-in admin could call any endpoint.
- **No audit log.** `audit_log` table existed in schema but was never written.
- Orders only had `status`, `notes`, `payment_status`; no fulfillment or prescription workflow in the API.
- Products API only exposed the original catalog columns (no sale price, GTIN/MPN, supplier, inventory, SEO).
- No dashboard aggregation endpoint, no Rx review, no shipments, no refunds, no reconciliation, no order export.
- `verify_admin()` never checked `is_active` of the admin row, never checked `locked_until`.

### Frontend (`src/routes/admin/*`)
- Pages: `dashboard`, `orders`, `products`, `accessories`, `users`, `team`, `posts`, `faqs`, `reviews`, `brands`, `coupons`, `leads`, `settings`, `profile`; login at `/admin`.
- `AdminAuth` stored only `username` and `sessionEndsAt`; no role/permission awareness.
- `AdminShell` sidebar was static — showed every page to every signed-in admin.
- No `rx`, `shipments`, `refunds`, `audit` pages.
- `dashboard.tsx` fetched the full orders list client-side and computed counts in the browser.

## 2. Gaps found (priority order)

| # | Severity | Gap | Resolution in this pass |
|---|----------|-----|--------------------------|
| 1 | High | No RBAC on any admin route | `ROLE_PERMISSIONS`, `require_permission()` on every admin route, UI role/permissions context + filtered sidebar |
| 2 | High | `verify_admin()` accepted disabled accounts and ignored lockout | `is_active` check, lockout window check, failed-attempt counter + `admin_login_attempts` |
| 3 | High | Legacy SHA-256 hashes, no transparent upgrade | bcrypt default for new/changed passwords; transparent upgrade on next successful login of legacy hash |
| 4 | High | No audit trail on mutations | `audit_log()` on 33 mutation paths + `GET /api/admin/audit` + audit page |
| 5 | High | Rx workflow missing (order flag only) | `rx_cases`/`rx_documents` created at checkout, `/api/admin/rx` list/detail/decision, Rx review page |
| 6 | High | No fulfillment tracking | `shipments` CRUD, order `fulfillment_status` aligned, `/admin/shipments` page |
| 7 | High | No refunds/reconciliation accounting | `refunds` CRUD (total ≤ order total guard), `manual_reconciliations` + order payment status updates, `/admin/refunds` page |
| 8 | Medium | No server-side dashboard metrics | `GET /api/admin/dashboard` with `dashboard_metrics()`; hides order metrics without `orders.view` |
| 9 | Medium | Products missing commercial/inventory/SEO fields | Extended `save_product`/`product_from_row`, full product editor |
| 10 | Medium | No orders export | `GET /api/admin/orders/export` guarded by `orders.export` + CSV button |
| 11 | Low | Coupons not counted on use | `coupons.used_count` increment when discount applied at checkout |

## 3. What this pass did NOT change
- Storefront public pages, cart, checkout flow, PayPal/bank-transfer logic (except coupon count + Rx row creation at order record time).
- Node `/src/routes/api/*` handlers remain as before; production API is the PHP front controller via `.htaccess`.
- No new DB migration was required — the schema (commit `65a6a6b`) already contained every table/column used. See `DATABASE_CHANGES.md`.
