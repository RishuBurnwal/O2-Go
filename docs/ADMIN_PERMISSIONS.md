# Admin Panel — Roles & Permissions (RBAC)

Enforcement lives in `public/api/index.php` (`ROLE_PERMISSIONS`, `admin_can()`, `require_permission()`). The same slugs are typed in `src/lib/admin-types.ts`. The UI nav filter is cosmetic — every API call re-checks on the server.

## Roles

`owner`, `admin`, `catalog`, `support`, `finance`, `rx_reviewer`, `fulfillment`, `analytics`.

- **owner** — implicit superuser (`['*']`). Only role that can manage admin accounts (`team` writes via `require_owner()`).
- **admin** — everything except team management.
- **catalog** — catalog + coupons.
- **support** — orders, leads, customers, Rx, content, reviews.
- **finance** — orders (view/export), finance, coupons, audit.
- **rx_reviewer** — orders view, Rx review, customers view.
- **fulfillment** — orders view/edit, shipments, catalog view.
- **analytics** — read-heavy: dashboard, orders, finance, catalog, leads, audit.

## Permission matrix

| Permission | owner | admin | catalog | support | finance | rx_reviewer | fulfillment | analytics |
|---|:--:|:--:|:--:|:--:|:--:|:--:|:--:|:--:|
| dashboard.view | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| orders.view | ✓ | ✓ |  | ✓ | ✓ | ✓ | ✓ | ✓ |
| orders.edit | ✓ | ✓ |  | ✓ |  |  | ✓ |  |
| orders.delete | ✓ | ✓ |  |  |  |  |  |  |
| orders.export | ✓ | ✓ |  |  | ✓ |  |  |  |
| catalog.view | ✓ | ✓ | ✓ |  |  |  | ✓ | ✓ |
| catalog.edit | ✓ | ✓ | ✓ |  |  |  |  |  |
| products.delete | ✓ | ✓ |  |  |  |  |  |  |
| accessories.view | ✓ | ✓ | ✓ |  |  |  |  |  |
| accessories.edit | ✓ | ✓ | ✓ |  |  |  |  |  |
| brands.view | ✓ | ✓ | ✓ |  |  |  |  |  |
| brands.edit | ✓ | ✓ | ✓ |  |  |  |  |  |
| brands.delete | ✓ | ✓ | ✓ |  |  |  |  |  |
| coupons.view | ✓ | ✓ | ✓ |  | ✓ |  |  |  |
| coupons.edit | ✓ | ✓ | ✓ |  | ✓ |  |  |  |
| coupons.delete | ✓ | ✓ | ✓ |  |  |  |  |  |
| content.view | ✓ | ✓ |  | ✓ |  |  |  |  |
| content.edit | ✓ | ✓ |  | ✓ |  |  |  |  |
| content.delete | ✓ | ✓ |  |  |  |  |  |  |
| reviews.view | ✓ | ✓ |  | ✓ |  |  |  |  |
| reviews.edit | ✓ | ✓ |  | ✓ |  |  |  |  |
| reviews.delete | ✓ | ✓ |  |  |  |  |  |  |
| leads.view | ✓ | ✓ |  | ✓ |  |  |  | ✓ |
| leads.edit | ✓ | ✓ |  | ✓ |  |  |  |  |
| leads.delete | ✓ | ✓ |  | ✓ |  |  |  |  |
| customers.view | ✓ | ✓ |  | ✓ |  | ✓ |  |  |
| customers.edit | ✓ | ✓ |  | ✓ |  |  |  |  |
| customers.delete | ✓ | ✓ |  |  |  |  |  |  |
| rx.view | ✓ | ✓ |  | ✓ |  | ✓ |  |  |
| rx.review | ✓ | ✓ |  | ✓ |  | ✓ |  |  |
| fulfillment.view | ✓ | ✓ |  |  |  |  | ✓ |  |
| fulfillment.edit | ✓ | ✓ |  |  |  |  | ✓ |  |
| fulfillment.delete | ✓ | ✓ |  |  |  |  | ✓ |  |
| finance.view | ✓ | ✓ |  |  | ✓ |  |  | ✓ |
| finance.edit | ✓ | ✓ |  |  | ✓ |  |  |  |
| settings.view | ✓ | ✓ |  |  |  |  |  |  |
| settings.edit | ✓ | ✓ |  |  |  |  |  |  |
| audit.view | ✓ | ✓ |  |  | ✓ |  |  | ✓ |

`owner` is shown as ✓ everywhere because it holds `*`.

## Endpoints without a permission slug
- `POST/DELETE /api/admin/login`, `GET /api/admin/me`, `GET /api/admin/heartbeat` — identity only (`require_admin()`).
- `GET /api/admin/account`, `POST /api/admin/account` — own password (any signed-in admin).
- `GET /api/admin/team` — any signed-in admin (read); `POST /api/admin/team`, `PATCH|DELETE /api/admin/team/<username>` — `require_owner()` only.

## Authentication behaviour
- Login lockout: 5 failed attempts within 15 minutes → account locked for 900 s; attempts recorded in `admin_login_attempts`.
- Disabled accounts (`is_active = 0`) cannot log in and lose sessions on disable.
- Password hashing: bcrypt for new/changed passwords; legacy SHA-256 upgraded on next successful login.
- Session: JWT + DB row, 30-minute idle slide, 24-hour absolute cap.

## Adding a permission (checklist)
1. Add the slug to `ROLE_PERMISSIONS` and the relevant roles in `public/api/index.php`.
2. Add it to `AdminPermission` in `src/lib/admin-types.ts`.
3. Guard the route with `require_permission($username, '<slug>')`.
4. Add it to the nav item `permission` in `src/components/admin/AdminShell.tsx` if it gates a page.
5. Update this document.
