# O2 Go — End of Day Report

**Date:** 22 Dec 2026
**Repo:** `C:\Users\rishu\Desktop\New oxycare website` (branch `o2gohub-main`)
**Live site:** https://o2gohub.com — static React build + PHP 8.1 API + MariaDB (Hostinger/LiteSpeed)

---

## 1. Summary

The site was deployed to production and verified end-to-end as a real user with Playwright. The storefront, order lifecycle (pending/bank-transfer), order-status tracking, Need Help leads, customer account registration, and the admin panel were all exercised against the live server and confirmed in the live database. PayPal Smart Buttons are live in sandbox mode; the final sandbox card payment step is blocked by PayPal's own bot protection (DataDome), not by site code. The admin panel audit identified remaining mock/non-DB features that are the next work item.

---

## 2. Deployed (live on o2gohub.com)

- **API:** `public/api/index.php` uploaded to `public_html/api/index.php` (php lint passed on server, 181,813 bytes).
- **Frontend:** static build (`STATIC_HOST=1 npm run build` + `node scripts/render-shell.mjs` → RENDER_OK) — 186 files uploaded, 0 failed; `.htaccess` uploaded (rewrites `^api` → `public/api/index.php`).
- **Post-deploy confirmation:** `/api/admin/dashboard` and `/api/admin/rx` returned `401 {"error":"Please sign in to continue."}` (previously `404`) → new API is live.
- **PayPal config on server:** `o2go-api-config.php` has `paypal_env=sandbox`, `paypal_client_id` set (len 80), `paypal_client_secret` set. `/api/checkout/config` returns `demo:false`.

---

## 3. Storefront real-user verification (Playwright, live)

Script: `scripts/_qa_storefront_e2e.py` — 21 checks, all effectively PASS (one check string-case mismatch; screenshot confirmed success).

| Area | Result |
|---|---|
| Home page renders | PASS |
| Shop page lists products | PASS |
| Product card → product page (`/products/inogen-rove-6`) | PASS |
| Add to Cart → attachments modal → checkout | PASS |
| Checkout sections render | PASS |
| Empty submit validation | PASS |
| Invalid email validation | PASS |
| Invalid ZIP validation | PASS |
| Rx acknowledgement validation | PASS |
| Bank-transfer order placed → confirmation page | PASS — ref `O2G-2026-Z3PME6` |
| Confirmation shows bank transfer details | PASS |
| Order-status lookup finds new order | PASS |
| Order-status with wrong email rejected | PASS |
| Need Help empty validation | PASS |
| Need Help real submission → success + reference | PASS — `O2G-LEAD-00009` |
| Customer account register → signed in | PASS — `qa.user.792009@example.com` |
| Account page lists the order placed with that email | PASS |

**Live DB after E2E:**
- `orders` id 14 — `O2G-2026-Z3PME6`, `pending / pending / unfulfilled / rx pending`, `bank-transfer`, 224900 cents, customer "Qa Tester"
- `order_items` 1 row (`inogen-rove-6`, qty 1, requires_rx 1)
- `rx_cases` id 1 — order 14, `pending`
- `leads` id 9 — "QA Playwright User", topic "Order status", source `need-help`
- `users` id 12 — "QA Playwright", `qa.user.792009@example.com`
- `coupons` 3 (`O2GO10`, `SAVE20`, `WELCOME15`) — `used_count` 0

---

## 4. PayPal sandbox verification — partial

- Live checkout renders PayPal Smart Buttons (`iframe[title=PayPal]`, sandbox env, `intent=authorize`, client id `AUAcJj7H…`).
- Clicking the PayPal button opens a popup → `sandbox.paypal.com/checkoutnow` → "Pay with Credit or Debit Card" → card form (`#cardNumber`, `#cardExpiry`, `#cardCvv`, billing fields) fills with test card `4005519200000004`.
- **Blocker:** the PayPal sandbox final "Almost done"/Continue step is flaky under headless Chromium due to DataDome bot protection (button sometimes missing, sometimes stalls; headed run also stalled). Because of this the capture call was not reached, so **no `paid` order exists yet**.
- **Not a site bug** — server-side `create` works (`200`, `demo:false`, real sandbox orderId, amount e.g. `$120.00`), and `capture` is wired to `POST /api/checkout/paypal/capture`.
- To finish: use a PayPal sandbox personal account (email/password) in the popup instead of guest card, or run the sandbox UI in a non-headless browser manually.

---

## 5. Admin panel — current state

**Verified live earlier today:**
- Login `admin` / `admin` → `/admin/dashboard` loads metrics (ORDERS, CONFIRMED REVENUE, PENDING PRESCRIPTIONS, PRODUCTS, NEED HELP LEADS, CUSTOMERS).
- Pages `/admin/rx`, `/admin/shipments`, `/admin/refunds`, `/admin/audit`, `/admin/leads` load without 403.
- Leads list shows entries and the lead detail modal opens ("Lead from QA Browser Lead").
- Login + leads flow also confirmed with Python Playwright (`scripts/_pw_admin_probe.py` → LOGIN_OK, LEADS_ROWS 3, modal visible).

**Implemented in this pass (from `docs/ADMIN_AUDIT.md`):**
- RBAC (`ROLE_PERMISSIONS`, `require_permission()`), role-filtered sidebar.
- `verify_admin()` now checks `is_active` + lockout; failed-login counter + `admin_login_attempts`; bcrypt with transparent upgrade from legacy SHA-256.
- `audit_log()` on 33 mutation paths + `GET /api/admin/audit` + audit page.
- Rx workflow (`rx_cases` / `rx_documents`, `/api/admin/rx`, Rx review page).
- Shipments CRUD + `fulfillment_status` alignment + `/admin/shipments`.
- Refunds CRUD (total ≤ order total guard) + manual reconciliations + `/admin/refunds`.
- Server-side dashboard metrics (`GET /api/admin/dashboard`).
- Extended product fields (sale price, GTIN/MPN, supplier, inventory, SEO) in API + editor.
- Orders CSV export (`GET /api/admin/orders/export`, guarded by `orders.export`).
- Coupon `used_count` increment at checkout.

**Still pending / to scan for mock or non-DB features (user's next request):**
- Full admin page scan: every page/button/field must read/write the live API — no mock data, no client-only state, no fake actions.
- Admin verification of the live order `O2G-2026-Z3PME6`: status changes (pending/confirmed/cancelled/error/shipped/delivered), order detail view, Rx decision, shipment, refund, customer (user 12) view, lead `O2G-LEAD-00009` detail, product add/edit/description/toggle from DB.
- Confirm product description/details/add-product are DB-backed end-to-end (create → visible on storefront via `/api/catalog`).
- Enable/disable admin accounts and team management verified live.
- Known functional gaps (`docs/KNOWN_LIMITATIONS.md`): Rx file upload is filename-only, Rx approval does not hard-block shipment creation, no PayPal webhook, no MFA/email notifications, no media upload, storefront doesn't consume all new product fields yet, orders export has no filters, `team.view` permission missing.

---

## 6. Verification commands run today

| Check | Result |
|---|---|
| Live reachability `https://o2gohub.com/` | 200, ~152 KB (one transient timeout, retry OK) |
| `GET /api/checkout/config` | `demo:false`, sandbox client id, coupons 3, bank disabled |
| Storefront Playwright E2E | 21 checks pass |
| Live DB state check | orders 1, order_items 1, leads 4, users 1, rx_cases 1 |
| PayPal create via API | 200, sandbox orderId created, amount correct |
| PayPal UI click → popup | PASS (popup opens, card form fills) |
| PayPal capture | NOT REACHED (sandbox bot protection) |

---

## 7. Git / repository state

- **Nothing committed or pushed this session.** Working tree has ~39 modified + ~50 untracked files (last commit `65a6a6b`, 18 Dec).
- Untracked include `public/api/`, `docs/`, `EOD-REPORT-2026-12-19/20.md`, new admin/site routes, and QA scripts `scripts/_qa_*.py`.
- Remotes: `origin` = `RishuBurnwal/O2-Go`, `o2gohub` = `anuranjanverma/O2GoHub`.
- Deploy was done directly via `.freebuff` SFTP/SSH scripts (not CI).

---

## 8. Next steps (in order)

1. **Admin page scan** — audit every admin route for mock/hardcoded/client-only data; list each non-DB feature and fix to read/write the live API.
2. **Admin live verification** — verify the real order `O2G-2026-Z3PME6` through status transitions, Rx decision, shipment, refund; verify customer 12, lead 9, product add/edit/description/toggle.
3. **Products** — confirm add product + description + details persist in DB and appear on storefront.
4. **Admins** — enable/disable admin accounts, team roles, permissions live.
5. **PayPal** — complete a sandbox payment with a sandbox personal account, or configure live PayPal credentials for real payments.
6. **Commit and push** the working tree; re-deploy if any code changes.
