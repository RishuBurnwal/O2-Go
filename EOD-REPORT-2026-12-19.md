# O2 Go — End of Day Report

**Date:** 19 Dec 2026
**Repo:** `C:\Users\rishu\Desktop\New oxycare website` — branch `o2gohub-main`
**Live site:** https://o2gohub.com (old temp host was `mutual-aqua-starling-65.hostingersite.com`)
**Stack on live:** static React build + PHP 8.1 API (`public_html/api/index.php`) + MariaDB. No Node runtime on the host.

---

## 1. Critical finding — the domain moved

The reason admin "was not accessible" was **not** the admin code. The hosting account's document root had been renamed:

| Item | Before | Now |
|---|---|---|
| Domain folder | `domains/mutual-aqua-starling-65.hostingersite.com/` | `domains/o2gohub.com/` |
| Old URL | returned **403 Forbidden** at `/` and **404** everywhere else | — |
| New URL | `o2gohub.com` had **no A record** at the time of the change | resolves to `82.25.107.150` |

Symptoms matched exactly what you saw:
- `/` → 403 Forbidden page
- `/admin` → the host's Drupal-style "This Page Does Not Exist" 404 page
- The admin panel that *did* render in your browser was a **7-day CDN-cached copy** of an older build (that is why it still showed "SQLite" and all-zero counters).

Actions taken:
- Located the real web root (`/home/u666556624/domains/o2gohub.com/public_html`) and confirmed all files were intact there.
- Updated both deploy scripts (`sftp_upload.py`, `_upload_index.py`) from the old path to the new root.
- Rebuilt + redeployed; DNS finished propagating during the session.
- Verified the origin serves `200` with `Host: o2gohub.com` on all three account IPs.

**Result:** https://o2gohub.com is live, and `https://o2gohub.com/admin` works.

---

## 2. Admin login — working and verified

Verified end-to-end in headless Chromium against the live domain:

| Check | Result |
|---|---|
| `POST /api/admin/login` (`admin` / `admin`) | `200`, returns JWT + HttpOnly cookie |
| Redirect to `/admin/dashboard` | PASS |
| Dashboard: 10 products, 78 accessories, 0 orders, 0 users | PASS (real DB counts) |
| `/admin/orders`, `/admin/products`, `/admin/accessories`, `/admin/users` | all load, no error boundary |
| Authenticated `GET`s (`/api/admin/me`, `/orders`, `/products`, `/accessories`, `/users`) | all `200` |
| Pre-login `/api/admin/me` | `401` — expected behaviour |
| Hard reload while signed in | session persists |
| Stale "SQLite" wording on admin pages | removed from live build |

Screenshots captured: `.freebuff/_shot4_dash.png`, `.freebuff/_shot_admin_dash.png`.

---

## 3. Session handling — JWT + 30-minute sliding idle + 24-hour hard cap (new)

Implemented exactly as requested: *stay signed in for up to 24 hours as long as the user is active at least once every 30 minutes.*

### How it works

Two independent clocks guard every session:

| Clock | Value | Extended by activity? |
|---|---|---|
| **Idle timeout** | 30 minutes (`ADMIN_IDLE_SECONDS = 1800`) | Yes — every authenticated request pushes it 30 min forward |
| **Absolute cap** | 24 hours (`ADMIN_MAX_SESSION_SECONDS = 86400`) from sign-in | **Never** |

A session dies at whichever deadline is reached first.

### Token format

- Compact **HS256 JWT**: `header.payload.signature`.
- Claims: `sub` (username), `jti` (session id matching the `admin_sessions` row), `iat`, `exp`.
- Secret: 64-char random hex stored in `o2go-api-config.php` (mode `600`) **outside** the web root. Falls back to a derived key if absent.
- The JWT proves we issued the token; the `admin_sessions` DB row proves it was not revoked. Both must agree.

### "Is the user still active?" — how it is detected

Detection happens on three layers, so a stale tab cannot stay alive forever:

1. **Server (authoritative):** the idle deadline in `admin_sessions.expires_at` is only pushed forward when a real request arrives. No request for 30 minutes → the row is deleted on the next check and the token is rejected with `401`.
2. **Client activity tracking:** the admin panel listens to `pointerdown`, `keydown`, `wheel`, `touchstart`, `focus`. Any of these resets the local "last activity" timestamp.
3. **Conditional heartbeat:** every 20 s the panel re-checks the clock. It calls `POST /api/admin/heartbeat` **at most every 5 minutes**, and **only if** the tab is visible *and* the user interacted within the last 5 minutes. A background tab that nobody touches simply ages out instead of being kept alive by a timer.

On each tick the panel also signs the user out locally if the 30-minute idle window or the 24-hour cap has passed, so the UI never sits on a dead session.

### Token rotation

Every successful authenticated call slides the idle window and returns a **freshly signed JWT** (via the `X-Admin-Token` response header plus a refreshed HttpOnly cookie). The browser stores the new token immediately in `adminFetch`, so the token in `localStorage` never holds an expired `exp`.

### Server-side guards

- `jwt_verify()` rejects a bad signature, a malformed token, or an expired `exp`.
- `admin_username_for_token()` additionally rejects unknown/revoked `jti`, clock-skewed `created_at`, an idle deadline in the past, or a `created_at` older than 24 h — and deletes the row in those cases.
- On login, expired rows are purged so `admin_sessions` cannot grow unbounded.
- Cookie is `HttpOnly`, `SameSite=Lax`, `Secure` when HTTPS is detected (directly or via `X-Forwarded-Proto`).
- `ACCESS-CONTROL-EXPOSE-HEADERS` set so the browser can read the rotation headers.

### Endpoints added/changed

| Endpoint | Purpose |
|---|---|
| `POST /api/admin/login` | Returns `token` + `session: { idleExpiresAt, absoluteExpiresAt, idleSeconds }` |
| `DELETE /api/admin/login` | Revokes the session row and clears the cookie |
| `GET /api/admin/me` | Returns `username` + session meta, slides the window |
| `POST\|GET /api/admin/heartbeat` | **New** — cheap keep-alive; slides the window, rotates the JWT |

### Verified behaviour (live server, real HTTP)

| Scenario | Result |
|---|---|
| Login | `exp - iat = 1800` s, `absoluteExpiresAt` = now + 24 h |
| Activity 2 s later | `200`, new JWT issued, `exp - iat = 1800` s again |
| Idle deadline forced into the past | `401`, DB row deleted |
| `created_at` backdated to 25 h | `401`, DB row deleted (absolute cap enforced even with a valid JWT) |
| `created_at` backdated to 23 h + activity | `200`; idle window capped at **0.5 h** and absolute at **1.0 h** — the cap is not overrun |
| Garbage token | `401` |
| Token via `Authorization: Bearer` | `200` (header, bearer, and cookie all accepted) |

---

## 4. Files changed

| File | Change |
|---|---|
| `public/api/index.php` | **New** — full PHP API: JWT auth, sliding idle + 24 h cap, heartbeat, orders/products/accessories/users CRUD |
| `src/components/admin/AdminAuth.tsx` | Activity tracking, 20 s idle check, 5-minute throttled heartbeat, local sign-out on expiry, `sessionEndsAt` exposed |
| `src/lib/admin-client.ts` | Reads `X-Admin-Token` from responses and stores the rotated JWT |
| `vite.config.ts` | Per-build id in asset filenames (defeats the 7-day CDN cache on `/assets/*`) |
| `.htaccess` | `/api/*` → `api/index.php`, 404 for missing assets, `no-cache` for HTML |
| `src/routes/admin/{dashboard,accessories,products,users}.tsx`, `src/lib/orders.server.ts` | Removed stale "SQLite" wording |

Deploy flow (unchanged, now pointing at the new root):
1. `set STATIC_HOST=1&& node node_modules\vite\bin\vite.js build`
2. `set TSS_PRERENDERING=true&& set TSS_CLIENT_OUTPUT_DIR=dist/client&& node scripts/render-shell.mjs`
3. `C:\Python315\python.exe .freebuff\sftp_upload.py .freebuff\host-creds.json dist\client /home/u666556624/domains/o2gohub.com/public_html`
4. `C:\Python315\python.exe .freebuff\_upload_index.py` — **mandatory**, step 3 clobbers `index.html`

---

## 5. Still open

Ordered by impact on a real customer. None of these block admin login any more.

| # | Item | Notes |
|---|---|---|
| 1 | **Checkout on live is broken** | The React form posts to `/api/checkout/bank-transfer` / `paypal/create` / `paypal/capture` / `checkout/config`. Those exist only as TanStack Node routes, so on PHP hosting they hit the router and 404. Needs PHP equivalents. |
| 2 | **PayPal credentials** | Waiting on your manager. Needs REST **Client ID + Client Secret** (sandbox + live), not classic API user/pass/signature. Without them the code runs in demo mode. |
| 3 | **Need Help page** | Sidebar entry + dedicated page (name, phone, email, current cart) → `POST /api/leads`. The `leads` table exists and is empty; no UI or endpoint yet. |
| 4 | **Storefront catalog is still static** | `src/lib/catalog.ts` builds from `productSeeds` / generated files. API serves `/api/admin/products|accessories` but there is no public catalog endpoint yet. |
| 5 | **Customer signup/login** | No routes exist. `users` and `customer_sessions` tables are empty. |
| 6 | **Housekeeping** | `nl_build.txt` in the repo root is untracked junk; the changes above are **not committed** yet. |
| 7 | Minor | `Minified React error #418` (hydration mismatch) appears on every page, storefront included. Cosmetic only, not user-visible. |

---

## 6. Credentials / access notes

- API config (DB creds + JWT secret) lives at `/home/u666556624/domains/o2gohub.com/o2go-api-config.php`, mode `600`, outside the web root.
- The Hostinger REST API was unreachable from both the server and this machine (Cloudflare error 1016/530), so DNS was left to propagate normally. If DNS needs changing again, it has to be done in hPanel.
- Rotating the JWT secret invalidates every existing admin session immediately — useful if you ever want a global sign-out.
