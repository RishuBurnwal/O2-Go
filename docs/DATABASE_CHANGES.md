# Database Changes — schema notes

## Summary
- **No new migration was required in this pass.** The existing schema (`db/schema.sql`, applied to the live DB in commit `65a6a6b`) already contained every table and column the new admin modules use.
- Live schema snapshot: `db/schema-snapshot.sql` (38 tables).

## Tables read/written by the admin panel

### Catalog
- `products` — used columns now include: `list_price`, `sale_price`, `price_effective_from`, `price_effective_to`, `description`, `gtin`, `mpn`, `requires_rx`, `inventory_behavior`, `stock_status` (enum `available|lead_time|backorder|unavailable`), `purchase_limit`, `supplier_ref`, `supplier_cost`, `seo_title`, `seo_description`, `canonical_policy`, `index_status`, `status`, `position`, `gallery`, `best_for`, `included`.
- `product_variants` — `product_slug`, `variant_code`, `label`, `price`, `sku`, `stock_status` (enum `in_stock|out_of_stock|backorder`), `is_active`, `position`. On product save the product's variants are deleted and re-inserted.
- `accessories`, `accessory_compatibility`, `brands`.
- `spec_definitions`, `spec_values` — present in schema; not yet exposed in the admin UI / API.

### Orders / commerce
- `orders` — `status`, `payment_status`, `fulfillment_status`, `rx_status`, `payment_method`, `payment_order_id`, `payment_capture_id`, `coupon_code`, `discount_cents`, `cancelled_at`, `source`, `user_id`, addresses/delivery/rx JSON, totals, notes.
- `order_items` — `requires_rx` set per line at checkout from `products.requires_rx` (accessory lines → 0).
- `rx_cases` — one row created at checkout when any line requires Rx (`status = 'pending'`, `submitted_at = NOW()`). Decision updates `status`, `reviewer`, `decision_reason`, `decided_at`.
- `rx_documents` — placeholder row created when `rx.fileName` is present at checkout (`object_key = pending-upload/<caseId>-<name>`, `scan_status = 'pending'`). No binary upload yet.
- `shipments` — `carrier`, `tracking_number` (unique), `supplier_ref`, `status` (enum `pending|shipped|delivered|returned`), `shipped_at`, `delivered_at`, `created_by`.
- `refunds` — `amount_cents`, `reason`, `provider_refund_id` (unique), `status` (enum `pending|approved|completed|failed`), `created_by`, `completed_at`.
- `manual_reconciliations` — `order_id`, `bank_reference` (unique), `amount_cents`, `currency`, `verified_by`, `verified_at`, `note`.
- `coupons` — `used_count` incremented on checkout when a discount is applied.
- `coupon_redemptions`, `payment_events`, `rma_requests`, `outbox_events`, `carts`, `cart_items` — in schema; not written by the admin panel in this pass.

### Identity / security
- `admins` — `role` enum (8 roles), `password_hash` (now bcrypt for new/changed), `salt` (empty for bcrypt), `failed_login_count`, `locked_until`, `last_login_at`, `is_active`.
- `admin_sessions`, `admin_login_attempts` — session tokens and login bookkeeping.
- `users`, `customer_sessions`, `customer_login_attempts`, `password_reset_tokens`, `email_verification_tokens`.

### CRM / content / system
- `leads`, `attribution_touches`, `reviews`, `posts`, `faqs`, `content_pages`, `settings`, `audit_log`.

## Data-shape notes
- `audit_log` rows store `before_json` / `after_json` snapshots (PHP `json_encode`); `entity` + `entity_id` identify the record.
- Product variants are authoritative in `product_variants` (the `products` row does not store battery options).
- `orders.total_cents` is the ceiling for completed refunds; refund logic sums completed rows per order.

## If you need a migration later
1. Add the `CREATE TABLE IF NOT EXISTS` / `ALTER TABLE` to `db/schema.sql`.
2. Record a version in `schema_migrations`.
3. Refresh `db/schema-snapshot.sql` + `.md` from the live DB.
4. Note the change in this file.
