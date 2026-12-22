# O2 Go / O2GoHub — Complete Project Report

**Date:** 22 Dec 2026
**Repo:** `C:\Users\rishu\Desktop\New oxycare website` (branch `o2gohub-main`)
**Live site:** https://o2gohub.com
**Stack:** static React SPA (TanStack Start build) + PHP 8.1 API front controller + MariaDB (Hostinger shared hosting / LiteSpeed)

> **Note on secrets:** this report includes server addresses, paths, ports and host-key fingerprints, but **not** plaintext passwords, DB passwords, JWT secret or PayPal secrets. Those live in `.freebuff/host-creds.json` (local, gitignored), `.env` (local, gitignored) and `o2go-api-config.php` on the server (mode 600, outside `public_html`).

---

## 1. What the project is

O2 Go is an oxygen concentrator e-commerce storefront with:

- **Storefront** (`/`, `/shop`, `/products/:slug`, `/compare`, `/brands`, `/blog`, `/survey`, `/contact`, `/need-help`, `/account`, `/order-status`, `/checkout`)
- **Checkout** with server-side pricing, coupons, shipping config, prescription (Rx) acknowledgement, PayPal and bank-transfer paths
- **Admin panel** (`/admin/*`) with RBAC, audit log, orders, products, accessories, Rx review, shipments, refunds, leads, users, team, content, settings

---

## 2. Server details

| Item | Value |
|---|---|
| Hosting | Hostinger shared hosting (LiteSpeed web server) |
| Domain | `o2gohub.com` (also `www.o2gohub.com`) |
| Server IP | `82.25.107.150` |
| SSH host | `82.25.107.150` |
| SSH port | `65002` |
| SSH user | `u666556624` |
| SSH auth | password (stored in `.freebuff/host-creds.json`) |
| Host keys (ssh-ed25519) | `SHA256:Q1lDP6/VPquTweL7f32ogxuAndAoaLVSPBWBTObcvEg`, `SHA256:cXnYj2xjOZV20y1jvr3YZQ/tnfpR7LtP2j8xqhYZvQI` |
| Home dir | `/home/u666556624` |
| Domain root | `/home/u666556624/domains/o2gohub.com` |
| Web root (public) | `/home/u666556624/domains/o2gohub.com/public_html` |
| API file | `/home/u666556624/domains/o2gohub.com/public_html/api/index.php` (181,813 bytes) |
| Server config | `/home/u666556624/domains/o2gohub.com/o2go-api-config.php` (mode 600, outside web root) |
| PHP | 8.1.34 CLI/NTS |
| Database server | MariaDB 12.3.4 (`193.203.184.249:3306`) |
| DB name / user | `u666556624_o2gohub` / `u666556624_o2gohub` |
| DB password | in local `.env` and server `o2go-api-config.php` (not copied here) |

**Web root contents (live):**

```
public_html/
  api/index.php        <- PHP front controller (all /api/* routes)
  assets/              <- hashed JS/CSS bundles
  images/
  index.html           <- pre-rendered SPA shell (152,899 bytes)
  favicon.svg
  robots.txt
  .htaccess
```

**Server config keys** (`o2go-api-config.php`): `db_host, db_port, db_name, db_user, db_pass, jwt_secret, paypal_env, paypal_client_id, paypal_client_secret`.
Live values: `paypal_env=sandbox`, client id + secret set, JWT secret set.

---

## 3. Database (38 tables, live counts)

MariaDB 12.3.4, DB `u666556624_o2gohub`.

`accessories=78, accessory_compatibility=124, admin_login_attempts=3, admin_sessions=1, admins=1, attribution_touches=0, audit_log=4, brands=5, cart_items=0, carts=0, content_pages=0, coupon_redemptions=0, coupons=3, customer_login_attempts=0, customer_sessions=1, email_verification_tokens=0, faqs=6, leads=5, manual_reconciliations=0, order_items=1, orders=1, outbox_events=0, password_reset_tokens=0, payment_events=0, posts=3, product_variants=17, products=10, refunds=0, reviews=9, rma_requests=0, rx_cases=1, rx_documents=0, schema_migrations=4, settings=6, shipments=0, spec_definitions=11, spec_values=110, users=1`

Notable live records:
- `orders` id 14 — `O2G-2026-Z3PME6`, pending/pending/unfulfilled/rx pending, bank-transfer, $2,249.00, qa.user.792009@example.com
- `leads` id 9 — QA Playwright User, "Order status", source need-help (plus leads 8, 7, 5)
- `users` id 12 — QA Playwright, qa.user.792009@example.com
- `rx_cases` id 1 — order 14 pending
- `coupons` — O2GO10, SAVE20, WELCOME15 (used_count 0)

---

## 4. Architecture

- **Serving:** `.htaccess` denies source/config/dotfiles, rewrites `^api` → `api/index.php`, serves real static files, returns 404 for missing `/assets/*` (so missing JS never falls through to HTML), and falls back to `index.html` for client routes. HTML is `Cache-Control: no-cache`.
- **API:** single PHP file `public/api/index.php` (no framework). Handles routing, auth (admin JWT/cookie + sessions; customer tokens), server-side pricing (`price_checkout`), coupons, order creation, PayPal create/capture, public catalog, leads, order-status lookup, customer account, and all admin CRUD.
- **Frontend:** hashed JS/CSS bundles in `assets/`, SPA shell `index.html`, `src/lib/catalog.ts` hydrates catalog data from `GET /api/catalog` at runtime (`hydrateCatalog`/`applyCatalog` + `useCatalogVersion()`).
- **Payments:** PayPal Smart Buttons via PayPal JS SDK using client id from `GET /api/checkout/config`; server calls `POST /api/checkout/paypal/create` and `POST /api/checkout/paypal/capture`. Bank transfer available as manual flow.
- Node API routes under `src/routes/api/*` are **not** used in production — PHP is the production backend.

---

## 5. What is implemented

### Storefront
- Home, Shop (filter/search/sort), Product detail, Compare, Brands, Blog, Survey, Contact, Need Help, Account, Order Status, Checkout.
- Cart with accessories/attachments modal, coupons from DB (`/api/checkout/config`), shipping config from DB, server-side price validation.
- Checkout validation (contact, shipping, Rx acknowledgement, Rx upload or send later, payment method).
- Order confirmation page with order reference and bank transfer details.
- Order-status lookup by order number + email (`POST /api/order-status`, wrong email rejected).
- Need Help lead form → `POST /api/leads` with real reference `O2G-LEAD-00xxx`.
- Customer register/login/me/orders (`/account`), session cookie/token.

### Admin panel (implemented per `docs/ADMIN_AUDIT.md`)
- RBAC: roles + `ROLE_PERMISSIONS`, `require_permission()` on admin routes, role-filtered sidebar.
- Login hardening: `is_active` + lockout check, `admin_login_attempts`, bcrypt with transparent upgrade from legacy SHA-256, 30-min idle / 24-h absolute session, JWT rotation via `X-Admin-Token`.
- Audit log on mutation paths + `GET /api/admin/audit` + `/admin/audit` page.
- Orders: list, detail, status updates, delete, CSV export (`orders.export`).
- Products: full editor including extended commercial/inventory/SEO fields; variants; accessories.
- Rx workflow: `rx_cases`/`rx_documents`, `/api/admin/rx` list/detail/decision, `/admin/rx` page.
- Shipments CRUD + fulfillment status alignment + `/admin/shipments`.
- Refunds CRUD (total ≤ order total guard) + manual reconciliations + `/admin/refunds`.
- Dashboard metrics from server (`GET /api/admin/dashboard`).
- Pages: dashboard, orders, products, accessories, users/customers, team, posts, faqs, reviews, brands, coupons, leads, settings, profile, rx, shipments, refunds, audit.
- Coupon `used_count` increment on checkout use.

### Storefront DB-driven content
- Products, accessories, brands, posts, FAQs, reviews, settings loaded from DB at runtime via `/api/catalog`.

---

## 6. What is NOT implemented / known gaps

(from `docs/KNOWN_LIMITATIONS.md` + live checks)

- **Rx document upload is filename-only** — no file bytes stored/scanned/downloadable.
- **Rx approval does not hard-block shipment creation** in the API (procedural only).
- **No PayPal webhook / event dedup**; refunds recorded manually (`provider_refund_id` stored).
- **PayPal is sandbox only** — live keys needed for real money; sandbox final capture step blocked by PayPal DataDome in headless Playwright.
- **Fulfillment gate inputs** (stock confirmation, dispute flag) not enforced in code.
- **Storefront doesn't consume all new product fields yet** (sale price, stock status, purchase limit, full SEO).
- **Orders export** has no date/status filter.
- **`team.view` permission missing** — any signed-in admin can list team; writes are owner-gated.
- **No MFA**, no email/outbox delivery, no media upload for product/blog images.
- **Accessory delete** reuses `accessories.edit`; no separate `accessories.delete`.
- **Admin scan for mock/non-DB features pending** — every admin page/button needs to be verified to read/write live API only.
- **Admin verification of the live order** (`O2G-2026-Z3PME6`), customer, lead, product add/edit/description, admin enable/disable pending.
- **No paid order yet** in DB (PayPal capture not reached).

---

## 7. How it was deployed (exact process)

All deployment was done from local Windows using Python `paramiko` scripts in `.freebuff/` (gitignored) — not via CI.

### Step 1 — Build static frontend
```bat
set STATIC_HOST=1&& npm run build
node scripts/render-shell.mjs
```
Build output in `dist/client`. `render-shell.mjs` produces the final `index.html` (RENDER_OK, ~152 KB) and rewrites `?url` CSS references to emitted hashed asset names.

### Step 2 — Upload API (before site)
```bat
C:\Python315\python.exe .freebuff\_upload_api.py
```
- SFTP puts `public/api/index.php` → `/home/u666556624/domains/o2gohub.com/public_html/api/index.php`
- `chmod 644`
- Runs `php -l` on the server (syntax check passed; "No syntax errors detected")

### Step 3 — Upload site
```bat
C:\Python315\python.exe .freebuff\_upload_site.py
```
- Connects via SFTP (host/port/user/password + host-key fingerprint check from `.freebuff/host-creds.json`)
- Clears remote `assets/` to avoid stale hashed bundles
- Uploads `dist/client` recursively → 186 files, 0 failed (skips `_shell.html` and never overwrites live `api/index.php`)
- Uploads `.htaccess` last (644)

### Step 4 — Verify
- Live probe `/api/admin/dashboard`, `/api/admin/rx`: before deploy 404, after deploy 401 `{"error":"Please sign in to continue."}` → new API live.
- `GET https://o2gohub.com/` → 200, ~152 KB.
- Playwright E2E + admin checks run against live site.

### SSH helper usage
```bat
C:\Python315\python.exe .freebuff\ssh_helper.py .freebuff\host-creds.json scripts\<script>.sh
```
Runs a shell script on the server via SSH (host key fingerprint enforced). Credentials file `.freebuff/host-creds.json` contains host, port, user, password, fingerprints.

---

## 8. Verification done (live)

| Check | Result |
|---|---|
| Storefront Playwright E2E (`scripts/_qa_storefront_e2e.py`) | 21/21 effective pass |
| Bank-transfer order | `O2G-2026-Z3PME6` created, tracked by order-status, visible in account |
| Need Help lead | `O2G-LEAD-00009` created and shown with reference |
| Customer account | registered, signed in, order list shown |
| Admin login `admin/admin` | works; dashboard metrics load |
| Admin pages `/admin/rx`, `/shipments`, `/refunds`, `/audit`, `/leads` | load, no 403; lead modal opens |
| PayPal Smart Buttons on live checkout | render (sandbox), popup opens, card form fills |
| PayPal capture | not reached — PayPal sandbox DataDome blocks headless final step |
| `tsc --noEmit` | pass (0 errors) |
| `npm test -- --run` | pass (4 files, 16 tests) |
| RBAC static scan (`scripts/_check_rbac.py`) | require_admin 34, require_permission 55, audit_log 39 |

---

## 9. Git state

- Last commit: `65a6a6b` (18 Dec) — "feat(db): complete schema for accounts, orders linkage, content + apply to live server".
- **All changes today and the previous session are uncommitted** (~39 modified, ~50 untracked including `public/api/`, new routes, `docs/`, QA scripts).
- Remotes: `origin` = `RishuBurnwal/O2-Go`, `o2gohub` = `anuranjanverma/O2GoHub`.

---

## 10. Where credentials live (not in this report)

| Secret | Location |
|---|---|
| SSH password | `.freebuff/host-creds.json` (local, gitignored) |
| DB password (local tools) | `.env` (local, gitignored) |
| DB password + JWT secret + PayPal keys (server) | `/home/u666556624/domains/o2gohub.com/o2go-api-config.php` (mode 600, outside web root) |
| Admin bootstrap | `admin` / `admin` (change before real production use) |

---

## 11. Next steps

1. Scan every admin page/action for mock or client-only data; wire all to live API.
2. Verify live order `O2G-2026-Z3PME6` in admin: status transitions, order detail, Rx decision, shipment, refund.
3. Verify customer (user 12), lead `O2G-LEAD-00009`, product add/edit/description, admin enable/disable.
4. Complete a PayPal sandbox payment (sandbox personal account) or set live PayPal credentials.
5. Commit + push working tree; re-deploy via scripts in section 7 if code changes.
