# Known Limitations

## Verification limits
- **PHP not executable locally.** All PHP changes in `public/api/index.php` were reviewed by hand and statically scanned (`scripts/_check_rbac.py`), not run. Deploy then smoke-test (see `TEST_REPORT.md`).
- New admin modules (`rx`, `shipments`, `refunds`, `audit`) have no automated tests; only existing admin tests cover dashboard/orders/products/users.

## Functional gaps still open
- **Rx document upload** is filename-only. Checkout creates an `rx_documents` placeholder row (`pending-upload/...`); no file bytes are stored, scanned, or downloadable. Rx review shows the filename list only.
- **Rx approval does not hard-block fulfillment** in the API; it updates `orders.rx_status` and the Rx case, but shipment creation does not currently refuse unapproved Rx orders. Enforcement is procedural via the UI/workflow.
- **PayPal webhook, event dedup, capture refunds** — not part of this pass; refunds are recorded manually (`provider_refund_id` stored).
- **Fulfillment gate inputs** (stock confirmation, dispute flag) are not enforced in code.
- **Storefront reads** — product pages/shop still rely on seeded catalog + `/api/catalog`; new product fields (sale price, stock status, purchase limit, SEO) are stored in the DB but not all consumed by the storefront UI/runtime yet.
- **Coupon discount server-side** — checkout now increments `used_count` when a discount is applied; confirm the server-side pricing path applies the same coupon rules as the UI (flagged earlier as a mismatch area).
- **Accessories permissions** — accessory delete reuses `accessories.edit`; no separate `accessories.delete` slug.
- **Orders export** is full-list CSV with no date/status filter.
- **Team read** (`GET /api/admin/team`) is visible to any signed-in admin (no `team.view` permission); only writes are owner-gated.
- **No MFA**, no email notifications/outbox delivery, no media upload for products/blog images.
- **No dedicated `products.delete` vs `catalog.edit` inconsistency** — delete requires `products.delete`, which is not granted to `catalog` role (only owner/admin can delete products).

## Environment / deployment notes
- Production is static files (`.htaccess`) + PHP front controller + MariaDB on Hostinger. Node `/src/routes/api/*` is not used in production.
- Build regenerates `src/routeTree.gen.ts`; commit it after adding routes.
- `orders.export` returns text/csv directly (bypasses `json_out`), handled by the browser via blob download.

## Follow-ups suggested
1. Smoke-test all new endpoints on Hostinger after deploy.
2. Add Rx upload to object storage + malware scan, and wire an Rx-approved gate into shipment creation.
3. Add Playwright tests for `/admin/rx`, `/admin/shipments`, `/admin/refunds`, `/admin/audit`.
4. Add date/status filters to orders export.
5. Decide whether to introduce a `team.view` permission and restrict team listing.
