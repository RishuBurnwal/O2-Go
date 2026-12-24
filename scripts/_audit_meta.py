# -*- coding: utf-8 -*-
# Table purposes + domain grouping for the audit DOCX.

GROUPS = [
 ("Identity, Access & Security", [
   ("admins", "Admin panel operator accounts. Holds username, role (owner/admin/catalog/support/finance/rx_reviewer/fulfillment/analytics), bcrypt password hash, is_active flag and last-login. Primary login table for /admin."),
   ("admin_sessions", "Active admin browser sessions. Token (PK), username FK -> admins.username, expiry (30 min idle / 24 h absolute), IP and user-agent. Powers logout-all and session revocation."),
   ("admin_login_attempts", "Audit of every admin login attempt (username, IP, success, time). Used for lockout throttling on repeated failures."),
   ("users", "Registered storefront customers (id, name, email, phone, role, status, password_hash, email_verified_at, last_login_at, failed_login_count, locked_until). One row per customer account."),
   ("customer_sessions", "Active storefront customer sessions. Token (PK), user_id FK -> users.id, expiry, IP, user-agent."),
   ("customer_login_attempts", "Storefront customer login attempt log for lockout throttling."),
   ("password_reset_tokens", "One-time password reset tokens issued to customers. user_id FK -> users.id, hashed token, expiry, consumed flag."),
   ("email_verification_tokens", "Email verification tokens for new customer sign-ups. user_id FK -> users.id."),
 ]),
 ("Catalog & Products", [
   ("products", "Master product table - 45 columns covering identity (slug PK, name, brand, type), pricing (price, list_price, sale_price, sale window), specs, media, commercial/inventory (inventory_behavior, stock_status, purchase_limit, supplier_ref/cost) and SEO (seo_title, seo_description, canonical_policy, index_status). brand FK -> brands.slug. slug is the human PK used by storefront routes."),
   ("product_variants", "Battery/variant options per product (variant_code, label, price, list_price, sku, stock_status, is_active). product_slug FK -> products.slug (CASCADE)."),
   ("brands", "Manufacturer/brand reference (slug PK, name, line, about, founded, flagship, logo, position, is_published). products.brand references brands.slug."),
   ("accessories", "Accessory catalog (id PK, name, price, image, note, is_published, position). Attached to products via accessory_compatibility."),
   ("accessory_compatibility", "Many-to-many join between accessories and products (accessory_id FK -> accessories.id, product_slug FK -> products.slug). Drives 'fits these models' and add-on modal."),
   ("spec_definitions", "Master list of spec fields (code PK, data_type, label, unit, group_name, comparison_direction, categories, source_document). Powers compare page."),
   ("spec_values", "Per-product spec values (product_slug FK -> products.slug, spec_code FK -> spec_definitions.code). Typed columns value_text, value_number, value_bool."),
 ]),
 ("Commerce: Orders, Pricing, Payments", [
   ("orders", "Core order table - reference (O2G-YYYY-XXXXXX) unique key, status/payment/fulfillment/rx states, payment_method, PayPal ids (payment_order_id, payment_capture_id), customer + shipping JSON, line totals (subtotal/discount/shipping/tax/total cents), coupon_code, notes, user_id FK -> users.id, cart_id FK -> carts.id, currency, timestamps."),
   ("order_items", "Line items for an order (order_id FK -> orders.id CASCADE). kind (product/accessory), ref (slug/id), name snapshot, qty, unit_price_cents, line_total_cents, requires_rx, meta JSON."),
   ("carts", "Persistent customer cart header (id PK, user_id FK -> users.id SET NULL, currency, timestamps)."),
   ("cart_items", "Cart line items (cart_id FK -> carts.id CASCADE, kind, ref, qty, unit price)."),
   ("coupons", "Discount coupons (code unique, kind percent/fixed, value, min_subtotal_cents, max_discount_cents, starts_at/ends_at, usage_limit, used_count, is_active)."),
   ("coupon_redemptions", "Record of coupon usage per order/user (coupon_id FK, order_id FK, user_id FK). Enforces usage limits."),
   ("payment_events", "Raw payment-provider events (provider_event_id, provider_order_id, provider_capture_id, type, status, amount, payload). Intended for PayPal webhook + dedup (webhook currently not wired)."),
   ("shipments", "Order shipment records (order_id FK -> orders.id, carrier, tracking_number, supplier_ref, status, shipped_at, delivered_at, created_by)."),
   ("refunds", "Refund records against orders (order_id FK -> orders.id, amount_cents, reason, provider_refund_id, status, created_by, completed_at)."),
   ("manual_reconciliations", "Manual bank-transfer reconciliation entries linked to an order (order_id FK -> orders.id)."),
   ("outbox_events", "Transactional outbox for outgoing emails/notifications (no worker consumes it yet)."),
 ]),
 ("Rx (Prescription) & After-Sales", [
   ("rx_cases", "Prescription review case per order (order_id FK -> orders.id, order_item_id FK -> order_items.id SET NULL, status pending/approved/rejected, reviewer, decision_reason, submitted_at, decided_at, expires_at)."),
   ("rx_documents", "Files attached to an Rx case (rx_case_id FK -> rx_cases.id CASCADE, filename, mime, size). NOTE: filename-only placeholder - no bytes stored yet."),
   ("rma_requests", "Return-merchandise-authorization requests (order_id FK -> orders.id, reason, status)."),
   ("attribution_touches", "Marketing attribution touches per lead (lead_id FK -> leads.id SET NULL, source/medium/campaign)."),
 ]),
 ("Content, Leads & Store Settings", [
   ("posts", "Blog posts (slug PK, title, category, excerpt, body HTML, image, read_minutes, status draft/published, published_at, seo_title, seo_description)."),
   ("faqs", "Global or product-specific FAQs (question, answer, position, is_published, product_slug FK -> products.slug SET NULL)."),
   ("reviews", "Customer reviews (product_slug FK -> products.slug SET NULL, author_name, rating, title, body, status, is_verified, published_at, user_id FK -> users.id SET NULL)."),
   ("content_pages", "Editable static/legal pages (slug PK, title, body, status, SEO). Currently 0 rows."),
   ("leads", "Contact / Need-Help leads (id PK, name, email, phone, contact_preference, topic, message, product_slug FK, page_path, source, status, assignee, follow-up, consent, linked_order_reference, user_id FK -> users.id)."),
   ("settings", "Key/value store config as JSON (settings.key PK): checkout.shipping, seo.defaults, store.address, store.bank, store.contact, store.hours. Read by storefront hydration + /api/checkout/config."),
 ]),
 ("Operations & Audit", [
   ("audit_log", "Immutable mutation log for the admin panel (actor, action, entity, entity_id, before_json, after_json, ip, created_at). Written on every admin write action."),
   ("schema_migrations", "Records which migration scripts were applied (name, applied_at)."),
 ]),
]
