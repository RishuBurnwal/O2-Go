# Admin Panel — Architecture

## Runtime shape (production)
```
Browser (React 19 SPA, dist/client)
   │  fetch /api/admin/*  (HttpOnly cookie o2go_admin + x-admin-token header)
   ▼
LiteSpeed/Apache  .htaccess  ── ^api(/.*)? ──▶  public/api/index.php  (PHP front controller)
                                                   │  PDO (mysql2-compatible MariaDB)
                                                   ▼
                                              Hostinger MariaDB (schema.sql, 38 tables)
```
- The site is a static build; **there is no Node server in production**. `src/routes/api/*` (TanStack handlers) exists for local/dev/SSR but is not the live backend.
- `public/api/index.php` is a single-file router: parses `REQUEST_URI` into `$segments`, matches `admin/...` blocks top-down, returns JSON via `json_out()` / `json_error()`.
- All state is in MariaDB; no sessions in memory.

## Admin authentication
- `POST /api/admin/login` → `verify_admin()` → `create_admin_session()` inserts into `admin_sessions`, signs a JWT (`admin_username_for_token()` verifies signature + row + `is_active`), sets HttpOnly `o2go_admin` cookie and returns `token`.
- Session slide: each authenticated call touches `expires_at = now + 30 min`, capped at `ADMIN_MAX_SESSION_SECONDS` (24 h). Rotated token is returned in `x-admin-token` response header; `admin-client.ts` stores it in `localStorage`.
- Lockout: `ADMIN_MAX_FAILED_LOGINS = 5` failures within `ADMIN_LOCK_SECONDS = 900` set `locked_until`; `verify_admin()` rejects until it passes. Attempts are written to `admin_login_attempts`.
- Password hashing: new/changed passwords use `password_hash()` (bcrypt). Legacy salted SHA-256 hashes are accepted once and transparently upgraded to bcrypt on next successful login.

## Authorization (RBAC)
- `ROLE_PERMISSIONS` (PHP const) maps role → permission slugs; `owner` = `['*']`.
- `admin_role()` reads the role from `admins`; `admin_permissions()` expands; `admin_can()` checks; `require_permission($username, $slug)` returns 403 JSON if missing.
- Every admin route except the identity/session endpoints (`login`, `me`, `heartbeat`, `account`, `team GET`, `team` item which uses `require_owner()`) calls `require_permission()`.
- Frontend mirrors this: `/api/admin/login|me|heartbeat` return `role` and `permissions`; `AdminAuthProvider` exposes `can(permission)`; `AdminShell` filters nav items by permission.
- Server is authoritative; the UI filter is cosmetic.

## Audit trail
- `audit_log($actor, $action, $entity, $entityId, $before, $after)` inserts into `audit_log` with `client_ip()`.
- Never throws (wrapped in try/catch) so a logging failure never breaks a committed mutation.
- Read via `GET /api/admin/audit?limit=&entity=` (`audit.view`) → `/admin/audit` page with before/after JSON viewer.

## Data model touchpoints
See `DATABASE_CHANGES.md`. Modules write to:
- Catalog: `products`, `product_variants`, `accessories`, `accessory_compatibility`, `brands`.
- Orders/commerce: `orders`, `order_items`, `rx_cases`, `rx_documents`, `shipments`, `refunds`, `manual_reconciliations`, `coupons`.
- Content/CRM: `posts`, `faqs`, `reviews`, `leads`, `users`, `settings`, `audit_log`.

## Frontend structure
- `src/routes/admin.tsx` — layout + `AdminGate` (redirect to `/admin` when unauthenticated).
- `src/components/admin/AdminAuth.tsx` — context: `ready, username, role, permissions, can, sessionEndsAt, signIn, signOut`; idle timer with heartbeat.
- `src/components/admin/AdminShell.tsx` — sidebar groups (Overview, Catalog, Content, People, System), permission-filtered, role badge, sign-out.
- `src/components/admin/AdminPage.tsx` — page heading, panels, shared field classes and modal.
- `src/routes/admin/<module>.tsx` — one route per module, uses `adminFetch()` from `src/lib/admin-client.ts` (attaches token, refreshes rotated token, normalizes errors).
- Types and permission list live in `src/lib/admin-types.ts` and must stay in sync with `ROLE_PERMISSIONS` and `docs/ADMIN_PERMISSIONS.md`.

## Conventions
- Errors: JSON `{ ok: false, message, code? }` via `json_error`.
- Success: `{ ok: true, ... }` or resource key; `201` for creates.
- IDs: numeric where possible; order lookups accept numeric id or `O2G-...` reference (`find_order_row`).
- Status enums kept in PHP consts (`ORDER_STATUSES`, `RX_STATUSES`, `FULFILLMENT_STATUSES`, `ADMIN_ROLES`).
