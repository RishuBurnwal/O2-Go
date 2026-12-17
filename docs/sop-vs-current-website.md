# O2 Go Hub — Developer SOP vs Current Website (notes)

Source doc: `.monkeycode/uploads/O2_Go_Hub_Developer_SOP__1_.docx` (v1.0, 11 Dec 2026)
Codebase: this repo (`o2gohub-main`, TanStack Start + Vite + SQLite admin panel)
Note: yeh working notes hain, koi signoff/approval nahi — gaps ko priority ke hisaab se dekhna hai.

---

## 1. Website me abhi kya hai (actual inventory)

### Stack
- TanStack Start (React 19, Vite, file-based router, SSR/SSG via prerender), Tailwind v4, shadcn/Radix UI components, TanStack Query, zod, sonner, lucide.
- Local SQLite (`node:sqlite`, `data/o2go.sqlite`, gitignored): `products`, `battery_options`, `accessories`, `admins`, `admin_sessions`, `users`, `orders`, `order_items`.
- Build: `STATIC_HOST=1 vite build` → `dist/client` + custom SPA shell (`scripts/render-shell.mjs`); CI GitHub Actions builds & rsyncs to Hostinger `public_html` over SSH. **Static host, koi Node server live nahi**.
- CI me sirf build/deploy hai — lint/typecheck/test nahi chalte.

### Public routes
| Route | Kya hai |
|---|---|
| `/` | Hero, featured products, ordering steps, brands, comparison table, why-us, guides, FAQ |
| `/shop` | Filter + sort (brand/type/battery/weight/settings/feature) — client-side |
| `/products/$slug` | 10 product pages: gallery, battery options (price change), add-to-cart, included items, specs, FAQ, hardcoded reviews |
| `/brands`, `/brands/$slug` | 5 brands (Inogen, OxyGo, CAIRE, Philips, ARYA) |
| `/compare` | 2–4 products side-by-side, 6 rows, min/max highlight |
| `/blog`, `/blog/$slug` | Static posts (`catalog.ts`) |
| `/survey` | Oxygen quiz — result client-side only, **kuch persist nahi hota** |
| `/contact` | Contact form — validation client-side, fake `O2G-YYYY-XXXXX` ref, **kuch submit/persist nahi hota** |
| `/checkout` | Cart → 5-step form → PayPal or bank transfer → confirmation (client-side order object) |
| `/admin`, `/admin/dashboard`, `/orders`, `/products`, `/accessories`, `/users` | Admin panel (login `admin`/`admin`), orders colour-coded (green confirmed / yellow pending / red cancelled+error), products/accessories/users CRUD |

### Checkout / payment (actual)
- `POST /api/checkout/paypal/create` → `buildOrder()` server-side validation; demo mode (no creds or `PAYPAL_ENV=demo`) me fake `DEMO-ORD-…` id; warna PayPal Orders v2 `intent: AUTHORIZE`. Order `pending` record hota hai.
- `POST /api/checkout/paypal/capture` → demo me `paid`; warna `/authorize` call → success par `paid`, fail par `failed` (`error` status).
- `POST /api/checkout/bank-transfer` → `pending` order, admin manually confirm karta hai.
- Order statuses: `pending`, `confirmed`, `cancelled`, `error`, `shipped`, `delivered`.
- Shipping: standard free, expedited flat constant. **Tax = 0.**
- Coupons: `COUPONS` map **client** (`CheckoutForm.tsx`: O2GO10, WELCOME15, SAVE20). Server `buildOrder()` discount apply **nahi** karta — server total = subtotal + shipping. Yaani UI me discount dikhta hai, DB me full amount record hota hai (mismatch).
- Rx: form sirf `acknowledged`, `sendLater`, `fileName` leta hai. **File ka content kahin upload nahi hota** — sirf filename store hota hai, halanki UI bolti hai "Uploaded at checkout". Koi Rx review/fulfillment gate nahi.
- PayPal **webhook endpoint nahi**, na idempotency/unique provider-id constraint, na refund/chargeback handling.
- Customer accounts nahi hain (`users` table admin CRUD ke liye hai, login nahi).
- Cart memory me hai (page reload par gayab); koi server cart/cart token nahi.

### Content / SEO / trust
- Product data static TS: `generated-products.ts` (10), `generated-accessories.ts` (78), seeded from `OCS-Products-All.csv`; admin edits DB me jaate hain, public site DB se **nahi** padhta (sync ke liye `scripts/export-catalog.ts` chala kar rebuild karna padta hai).
- Ratings/reviews hardcoded: har product 5★ with invented reviewCount (42, 11, …), generic reviews with strong claims ("quieter than my refrigerator").
- `store` info hardcoded in `catalog.ts`: phone, email, address (Glendale CA), hours, **bank details placeholder** (First National Commerce Bank / account 4059…), comment khud bolta hai "update with real business account".
- SEO: per-route `title`/`description`/OG basics; `robots.txt` allow-all; **no sitemap, no JSON-LD, no canonical, no noindex on cart/search** (sirf `/checkout` + `/admin` noindex).
- Footer: "Prescription Info / Shipping / Returns & Refunds / Privacy Policy / Terms of Service / HIPAA Notice" — sab **non-clickable text**, policy pages exist hi nahi.
- Images: local `public/images` only, no admin media upload. `public/images` me kuch unused/spare photos bhi hain.
- Tests: vitest 4 files / 15 tests + `scripts/smoke-admin.ts` (local dev server ke against).

### Admin (actual)
- Single hardcoded-ish admin `admin`/`admin` (SHA-256 + salt hash, random 16-byte salt, `admins` table); session token `admin_sessions`, 7-day, `localStorage` + HttpOnly cookie.
- Koi roles/RBAC nahi, koi MFA nahi, koi rate limit/lockout nahi. `users` table me `role`/`status` fields hain par koi auth use nahi karta.
- Admin me: orders (status dropdown, note, delete), products CRUD (except image upload), accessories CRUD, users CRUD. Koi payments/reconciliation, leads, Rx, fulfillment/tracking, promotions, CMS/pages, settings, reports screens nahi.

---

## 2. SOP document kya kehta hai (summary)

- **Objective**: Oxygen Care Supply (OCS) jaisa functional reference, par independent **O2 Go Hub** brand ka US e-commerce storefront. Ops team bina developer ke manage kar sake.
- **Architecture recommendation**: **Medusa v2 + Next.js App Router + TypeScript + PostgreSQL (+ Redis)**. Custom commerce engine (cart/inventory/pricing/orders/payments/refunds) scratch se na banayein; Medusa ke native modules use karein. Gate 0 me repo audit + Medusa spike + ADR pehle.
- **Modules**:
  - Catalog: products/variants/SKU/GTIN/inventory/supplier-on-demand/price rules/draft-publish.
  - Specs + comparison registry (data-driven, `ProductComparison({leftSlug, rightSlug, view})`, curated pair pages).
  - Cart/checkout: guest checkout, server-side totals, coupons with expiry, tax/shipping rules, idempotency, draft/staff orders.
  - Payments: PayPal server-side + **webhook signature verify**, dedup event/capture IDs, separate payment state vs order state; bank transfer manual reconciliation with proof/actor/audit.
  - **Rx module**: private encrypted storage, quarantine + malware scan, authorized reviewer decisions, **server-enforced fulfillment invariant** (paid AND Rx approved AND stock confirmed AND not disputed).
  - Admin: full RBAC role matrix (owner, catalog/editor, support, finance, Rx reviewer, fulfillment, PPC/SEO), MFA, audit logs — server-enforced, not hidden UI.
  - Fulfillment/RMA, supplier confirmation, tracking, refunds.
  - Leads/calls/attribution + first-party reporting.
  - Analytics: internal event contract; external GA4/Ads/GTM only after privacy approval, no PII/health data, no session replay.
  - SEO/CMS: per-page meta/canonical/robots, JSON-LD, dynamic sitemap, redirects, draft/publish, accessibility WCAG 2.2 AA, perf budgets.
  - Security/ops: TLS, CSP, rate limiting, CSRF, encrypted backups, monitoring, RPO ≤24h / RTO ≤4h, versioned migrations, rollback.
  - Emails/outbox with retries + provider config (SPF/DKIM/DMARC).
  - **Work gates**: G0 discovery/ADR → G1 infra+catalog+UI → G2 cart+payment+Rx+orders → G3 CMS/SEO/leads → G4 migration/QA → G5 launch. P0 no-go list me payment mismatch, Rx bypass, role bypass, wrong tax/price, no rollback etc.
  - Content: original copy, genuine verified reviews only, no unsubstantiated "FAA approved"/claims; OCS content/reviews blindly copy na karein.

---

## 3. Main differences (doc vs website)

| Area | SOP | Website now | Gap |
|---|---|---|---|
| Architecture | Medusa v2 + Next.js + Postgres + Redis; standalone server | TanStack Start + static build + local SQLite; live host static only | **Major divergence** — custom commerce engine, against SOP recommendation; live host API/DB serve nahi kar sakta |
| Commerce engine | Native Medusa modules | Hand-rolled cart in React state + `buildOrder()` | No inventory, no server cart, no reservations, no variants beyond battery options |
| Products/catalog | DB-backed, draft/publish, inventory/supplier, cost, GTIN, media | Static TS generated files; admin edits SQLite only, live site stale until export+deploy | No publish workflow, no media upload, no inventory/stock, no cost/supplier fields |
| Admin auth | RBAC roles + MFA + audit | Single `admin`/`admin`, SHA-256, no rate limit, no roles/MFA/audit | **Security gap** — default password, no least privilege |
| Customers/accounts | Guest + account, order history, secure order view | No accounts; `users` table not linked to login | Missing |
| Pay checkout | Server-authoritative + webhook verify + dedup + refunds/disputes | Create/authorize only; no webhook, no dedup unique constraints, no refunds, browser-triggered capture | Payments incomplete; race/duplicate webhook unhandled |
| Bank transfer | Manual reconciliation with proof, actor, second-person approval | Status dropdown se admin manually confirm/paid, no proof/audit | Reconciliation not audited; any admin can mark paid |
| Coupons/tax | Server-side coupons with expiry + tax/shipping rules | Coupons client-only; server ignores discount; tax 0; flat shipping | **Price mismatch between UI and DB** — must fix |
| Rx workflow | Independent secure module (+private storage, scan, reviewer, fulfillment guard) | Only `fileName` string stored; file never uploaded; no gate | **P0 gap** — Rx is not actually collected or verified |
| Fulfillment/RMA | Release gate, supplier confirm, tracking, RMA, stock checks | Order status dropdown only (`shipped`/`delivered`) | Missing |
| Leads/calls/attribution | Lead entity, callbacks, source, SLA, reporting | Contact/survey purely client-side, nothing persisted; no callback modal | Missing completely |
| Analytics/consent | Internal event contract, consent gating, no PII | No analytics/tags at all | Missing (and actually safer — no sensitive leak) |
| SEO/CMS | Sitemap, JSON-LD, canonical, redirects, editor CMS, 301s | Basic meta only; robots allow-all; footer policy links dead; no sitemap/schema/canonical | Missing; needs policy/legal pages at minimum |
| Reviews/trust | Genuine verified reviews only; claims substantiated | 5★ everywhere with invented counts + generic review text; "HIPAA Notice" text without page | **Compliance/trust risk** — remove or replace with real data |
| Contact/store info | Admin-controlled brand details, real seller | Hardcoded placeholder bank info + Glendale address/phone in code | Needs real business details; bank details should be restricted/admin-managed |
| Email/notifications | Transactional emails + outbox retries | None | Missing |
| Order tracking/emails | Status notifications | None | Missing |
| Testing/CI | Unit+integration+Playwright+axe, CI on PR, staging | 15 vitest + local smoke; CI only build/deploy | Partial |
| Docs/handover | ADRs, ERD, API contracts, runbooks | None in repo | Missing |

### Jo SOP se match/behtar hai
- SSR/SSG friendly routing + clean responsive UI, accessible form patterns (focus first error, dialog a11y hook), mobile-friendly layout.
- Server-side validation of checkout (`buildOrder`) — price/quantity client se trust nahi hota.
- `robots` noindex on `/checkout` and `/admin`.
- SQLite admin working locally with colour-coded order statuses; basic product/accessory/user CRUD.
- No analytics/session replay installed → SOP ke privacy concerns ke against safe default.
- `.htaccess` hardens source/db file serving on shared host.

---

## 4. Sabse pehle dhyan dene wale (practical next steps)
1. **Coupon mismatch**: chhota fix — ya client coupon hata do, ya server `buildOrder` me coupon apply karo.
2. **Rx upload**: UI "upload" bolti hai par file send nahi hoti — ya to upload implement karo (secure storage) ya wording honest karo ("prescription order ke baad email karein").
3. **Fake reviews/ratings** hatao ya "verified" data se replace karo (SOP + trust/legal risk).
4. **Admin default password** badlo / env se lo, session expiry check, login rate limit.
5. **Live host limitation**: static hosting par `/api/*` + SQLite chal nahi sakte — admin/checkout live use ke liye Node runtime + DB hosting chahiye (ya Medusa/Postgres route SOP ke hisaab se).
6. **Policy pages + sitemap + JSON-LD** minimum SEO/legal ke liye.
7. **Payments**: webhook + dedup + refunds; bank transfer ke liye reconciliation fields/audit.
8. **Leads**: contact/survey ko server-side persist karo (lead table + admin screen) — ye SOP ka P0 hai.
9. Bada decision: SOP Medusa v2 + Postgres recommend karta hai; agar usi route par jana hai to Gate 0/ADR ke saath abhi migrate karna sasta padega, baad me mehnga.
