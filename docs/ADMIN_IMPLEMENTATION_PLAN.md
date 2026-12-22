# Admin Panel — Implementation Plan (as executed)

Goal: turn the existing admin panel into a role-based, audited e-commerce operations back office without changing storefront behaviour.

## Phase 1 — RBAC foundation (done)
- Add `ROLE_PERMISSIONS`, `admin_role`, `admin_permissions`, `admin_can`, `require_permission`, `client_ip`, `audit_log`, `list_audit_log`.
- Add `verify_admin` active/lockout checks, `record_admin_login_attempt`, `ADMIN_MAX_FAILED_LOGINS=5`, `ADMIN_LOCK_SECONDS=900`.
- Return `role` and `permissions` from `login`, `me`, `heartbeat`.

## Phase 2 — Route hardening + audit (done)
- Replace bare `require_admin()` with `require_admin()` + `require_permission()` on every admin route.
- Add `audit_log()` calls to every mutating route with before/after snapshots.
- Keep `team` write routes owner-only with audit; expose `myRole` on `team GET`.

## Phase 3 — New backend modules (done)
- `dashboard_metrics()` + `GET /api/admin/dashboard` (order metrics hidden without `orders.view`).
- `GET /api/admin/audit` (filter by entity, limit).
- Rx: `list_rx_cases`, `get_rx_case`, `decide_rx_case`; routes `admin/rx` list and `admin/rx/<id>` GET + POST/PATCH decision.
- Fulfillment: `list_shipments`, `save_shipment`, `delete_shipment`; routes `admin/shipments` GET/POST and `admin/shipments/<id>` PATCH/DELETE.
- Payments: `list_refunds`, `save_refund` (total ≤ order total validation), `record_reconciliation`; routes `admin/refunds` GET/POST, `admin/refunds/<id>` PATCH, `admin/reconciliations` POST.
- Orders: `GET /api/admin/orders/export` (CSV, `orders.export`), `order_from_row`/`order_item_from_row` extended, `update_order` handles `fulfillmentStatus`, `rxStatus`, `couponCode`, `notes`, valid status transitions, `cancelled_at`.
- Products: `product_from_row` + `save_product` extended to all commercial, inventory, supplier, SEO fields and variant SKU/stock/active columns.
- Checkout: `record_checkout_order` derives `requires_rx` per line, opens `rx_cases` (+ optional `rx_documents`) for Rx orders, sets `not_required` otherwise, increments `coupons.used_count`.
- Accounts: new/changed admin passwords use bcrypt (`hash_admin_password` → `password_hash_modern`).

## Phase 4 — Frontend (done)
- `admin-types.ts`: expanded `AdminProduct`, `AdminOrder` (+ discount/coupon/fulfillment/rx/userId/source), new types (`AdminRxCase`, `AdminShipment`, `AdminRefund`, `AdminAuditEntry`, `AdminDashboardMetrics`, `AdminPermission`, `RxDocument`), `ADMIN_ROLES`, `hasPermission`, extra `STATUS_LABELS`, `statusTone` buckets.
- `AdminAuth.tsx`: `role`, `permissions`, `can`, stores/rehydrates identity.
- `AdminShell.tsx`: permission-filtered nav, role badge, new nav items.
- `AdminPage.tsx`: extend `AdminPageSection` with `rx`, `shipments`, `refunds`, `audit`.
- New routes: `admin/rx.tsx`, `admin/shipments.tsx`, `admin/refunds.tsx`, `admin/audit.tsx`.
- `admin/dashboard.tsx`: use `/api/admin/dashboard`, permission-aware optional panels.
- `admin/products.tsx`: full editor (pricing/sale window, compliance/inventory, specs/copy, SEO, variant stock/SKU/active).
- `admin/orders.tsx`: fulfillment + Rx selectors, discount/coupon display, CSV export button (permission-gated), delete.
- `admin/team.tsx`: `replace` → `replaceAll` for multi-word roles.

## Phase 5 — Verification (done)
- `npx tsc --noEmit` clean.
- `npm run build` succeeded (route tree regenerated with the new routes).
- `npm test -- --run`: 4 files / 16 tests passed.
- PHP could not be executed locally (no PHP binary on this machine); syntax reviewed manually. See `TEST_REPORT.md` and `KNOWN_LIMITATIONS.md`.

## Phase 6 — Documentation (done)
- This docs pack (`docs/ADMIN_*.md`, `DATABASE_CHANGES.md`, `TEST_REPORT.md`, `KNOWN_LIMITATIONS.md`).

## Explicitly deferred
- Media/Rx file upload to real object storage (currently filename-only `rx_documents` placeholder rows).
- PayPal webhook + event dedup (outside admin panel scope).
- MFA for admins, email notifications/outbox delivery.
- Storefront wired to read every new admin field at runtime (catalog still uses seeded TS + `/api/catalog`).
