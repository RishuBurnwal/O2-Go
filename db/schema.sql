-- ============================================================================
-- O2 Go Hub — complete MariaDB schema (SOP sections 11-14, 21-22)
-- Target: MariaDB 10.6+ / 12.x (Hostinger), InnoDB, utf8mb4
-- This file is idempotent: CREATE TABLE IF NOT EXISTS.
-- ============================================================================

SET NAMES utf8mb4;
SET time_zone = '+00:00';

-- Migration bookkeeping (one row per applied schema version)
CREATE TABLE IF NOT EXISTS schema_migrations (
  version VARCHAR(80) NOT NULL,
  applied_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (version)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- 1. Catalog: brands, products, variants, accessories, compatibility
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS brands (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  slug VARCHAR(80) NOT NULL,
  name VARCHAR(120) NOT NULL,
  line VARCHAR(255) NOT NULL DEFAULT '',
  about TEXT NOT NULL,
  founded VARCHAR(10) NOT NULL DEFAULT '',
  flagship VARCHAR(120) NOT NULL DEFAULT '',
  logo VARCHAR(500) NOT NULL DEFAULT '',
  position INT NOT NULL DEFAULT 0,
  is_published TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  UNIQUE KEY uk_brands_slug (slug),
  KEY ix_brands_published (is_published, position)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS products (
  slug VARCHAR(120) NOT NULL,
  name VARCHAR(255) NOT NULL,
  brand VARCHAR(80) NOT NULL,
  type VARCHAR(20) NOT NULL DEFAULT 'Portable',
  price DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  list_price DECIMAL(10,2) NULL,
  sale_price DECIMAL(10,2) NULL,
  price_effective_from DATETIME NULL,
  price_effective_to DATETIME NULL,
  image VARCHAR(1000) NOT NULL DEFAULT '',
  gallery JSON NULL,
  tagline VARCHAR(500) NOT NULL DEFAULT '',
  short TEXT NOT NULL,
  description TEXT NULL,
  weight DECIMAL(8,2) NOT NULL DEFAULT 0.00,
  settings VARCHAR(120) NOT NULL DEFAULT '',
  max_setting INT NOT NULL DEFAULT 0,
  battery VARCHAR(120) NOT NULL DEFAULT '',
  battery_hours DECIMAL(6,2) NOT NULL DEFAULT 0.00,
  warranty VARCHAR(255) NOT NULL DEFAULT '',
  noise VARCHAR(120) NOT NULL DEFAULT '',
  faa TINYINT(1) NOT NULL DEFAULT 0,
  sku VARCHAR(64) NULL DEFAULT NULL,
  delivery VARCHAR(255) NOT NULL DEFAULT '',
  dimensions VARCHAR(255) NOT NULL DEFAULT '',
  best_for JSON NULL,
  included JSON NULL,
  -- SOP catalog extensions
  status ENUM('draft','published','archived') NOT NULL DEFAULT 'published',
  requires_rx TINYINT(1) NOT NULL DEFAULT 1,
  inventory_behavior ENUM('supplier_on_demand','in_stock','backorder','preorder','discontinued') NOT NULL DEFAULT 'supplier_on_demand',
  stock_status ENUM('available','lead_time','backorder','unavailable') NOT NULL DEFAULT 'available',
  purchase_limit INT NULL,
  supplier_ref VARCHAR(120) NOT NULL DEFAULT '',
  supplier_cost DECIMAL(10,2) NULL,
  supplier_confirmed_at DATETIME NULL,
  supplier_confirmation_expires_at DATETIME NULL,
  gtin VARCHAR(32) NOT NULL DEFAULT '',
  mpn VARCHAR(64) NOT NULL DEFAULT '',
  seo_title VARCHAR(255) NOT NULL DEFAULT '',
  seo_description VARCHAR(500) NOT NULL DEFAULT '',
  canonical_policy VARCHAR(40) NOT NULL DEFAULT 'self',
  index_status ENUM('index','noindex') NOT NULL DEFAULT 'index',
  position INT NOT NULL DEFAULT 0,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (slug),
  KEY ix_products_brand (brand),
  KEY ix_products_status (status, position),
  UNIQUE KEY uk_products_sku (sku),
  CONSTRAINT fk_products_brand FOREIGN KEY (brand) REFERENCES brands (slug) ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS product_variants (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  product_slug VARCHAR(120) NOT NULL,
  variant_code VARCHAR(80) NOT NULL,
  label VARCHAR(160) NOT NULL,
  price DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  list_price DECIMAL(10,2) NULL,
  sku VARCHAR(64) NULL DEFAULT NULL,
  stock_status ENUM('in_stock','out_of_stock','backorder') NOT NULL DEFAULT 'in_stock',
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  position INT NOT NULL DEFAULT 0,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  UNIQUE KEY uk_variant_code (product_slug, variant_code),
  KEY ix_variants_product (product_slug, position),
  KEY ix_variants_sku (sku),
  CONSTRAINT fk_variants_product FOREIGN KEY (product_slug) REFERENCES products (slug) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS accessories (
  id VARCHAR(120) NOT NULL,
  name VARCHAR(255) NOT NULL,
  price DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  image VARCHAR(1000) NOT NULL DEFAULT '',
  note TEXT NOT NULL,
  is_published TINYINT(1) NOT NULL DEFAULT 1,
  position INT NOT NULL DEFAULT 0,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  KEY ix_accessories_position (position)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS accessory_compatibility (
  accessory_id VARCHAR(120) NOT NULL,
  product_slug VARCHAR(120) NOT NULL,
  PRIMARY KEY (accessory_id, product_slug),
  KEY ix_compat_product (product_slug),
  CONSTRAINT fk_compat_accessory FOREIGN KEY (accessory_id) REFERENCES accessories (id) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_compat_product FOREIGN KEY (product_slug) REFERENCES products (slug) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- 2. Structured specification registry (SOP section 08)
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS spec_definitions (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(80) NOT NULL,
  data_type ENUM('text','number','boolean','enum') NOT NULL DEFAULT 'text',
  label VARCHAR(160) NOT NULL,
  unit VARCHAR(40) NOT NULL DEFAULT '',
  group_name VARCHAR(80) NOT NULL DEFAULT 'General',
  display_order INT NOT NULL DEFAULT 0,
  regular_view TINYINT(1) NOT NULL DEFAULT 1,
  comparison_direction ENUM('lower_better','higher_better','none') NOT NULL DEFAULT 'none',
  categories VARCHAR(255) NOT NULL DEFAULT '',
  source_document VARCHAR(255) NOT NULL DEFAULT '',
  verified_at DATETIME NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  UNIQUE KEY uk_spec_code (code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS spec_values (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  product_slug VARCHAR(120) NOT NULL,
  spec_code VARCHAR(80) NOT NULL,
  value_text VARCHAR(500) NULL,
  value_number DECIMAL(12,4) NULL,
  value_bool TINYINT(1) NULL,
  conditions VARCHAR(255) NOT NULL DEFAULT '',
  reviewer VARCHAR(80) NOT NULL DEFAULT '',
  verified_at DATETIME NULL,
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  UNIQUE KEY uk_spec_value (product_slug, spec_code),
  CONSTRAINT fk_specval_product FOREIGN KEY (product_slug) REFERENCES products (slug) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_specval_def FOREIGN KEY (spec_code) REFERENCES spec_definitions (code) ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- 3. Promotions / coupons (server-authoritative)
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS coupons (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(40) NOT NULL,
  kind ENUM('percent','fixed') NOT NULL DEFAULT 'percent',
  value DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  min_subtotal_cents INT NOT NULL DEFAULT 0,
  max_discount_cents INT NULL,
  starts_at DATETIME NULL,
  ends_at DATETIME NULL,
  usage_limit INT NULL,
  used_count INT NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  UNIQUE KEY uk_coupons_code (code),
  KEY ix_coupons_active (is_active, starts_at, ends_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- 4. Customers / users
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS users (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(160) NOT NULL,
  email VARCHAR(255) NOT NULL,
  phone VARCHAR(40) NOT NULL DEFAULT '',
  role VARCHAR(30) NOT NULL DEFAULT 'customer',
  status VARCHAR(20) NOT NULL DEFAULT 'active',
  password_hash VARCHAR(255) NULL,
  email_verified_at DATETIME NULL,
  last_login_at DATETIME NULL,
  failed_login_count INT UNSIGNED NOT NULL DEFAULT 0,
  locked_until DATETIME NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  UNIQUE KEY uk_users_email (email),
  KEY ix_users_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- 5. Admin auth + roles (server-enforced least privilege)
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS admins (
  username VARCHAR(60) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  salt VARCHAR(64) NOT NULL,
  role ENUM('owner','admin','catalog','support','finance','rx_reviewer','fulfillment','analytics') NOT NULL DEFAULT 'owner',
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  last_login_at DATETIME NULL,
  failed_login_count INT UNSIGNED NOT NULL DEFAULT 0,
  locked_until DATETIME NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (username)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS admin_sessions (
  token VARCHAR(128) NOT NULL,
  username VARCHAR(60) NOT NULL,
  expires_at BIGINT NOT NULL,
  ip VARCHAR(64) NOT NULL DEFAULT '',
  user_agent VARCHAR(255) NOT NULL DEFAULT '',
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (token),
  KEY ix_sessions_user (username),
  KEY ix_sessions_expires (expires_at),
  CONSTRAINT fk_sessions_admin FOREIGN KEY (username) REFERENCES admins (username) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS admin_login_attempts (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  username VARCHAR(60) NOT NULL,
  ip VARCHAR(64) NOT NULL DEFAULT '',
  success TINYINT(1) NOT NULL DEFAULT 0,
  attempted_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY ix_login_attempts (username, attempted_at),
  KEY ix_login_attempts_ip (ip, attempted_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- 5b. Customer accounts sessions (server-side customer login state)
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS customer_sessions (
  token VARCHAR(128) NOT NULL,
  user_id INT UNSIGNED NOT NULL,
  expires_at BIGINT NOT NULL,
  ip VARCHAR(64) NOT NULL DEFAULT '',
  user_agent VARCHAR(255) NOT NULL DEFAULT '',
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (token),
  KEY ix_customer_sessions_user (user_id),
  KEY ix_customer_sessions_expires (expires_at),
  CONSTRAINT fk_customer_sessions_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS customer_login_attempts (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  email VARCHAR(255) NOT NULL DEFAULT '',
  ip VARCHAR(64) NOT NULL DEFAULT '',
  success TINYINT(1) NOT NULL DEFAULT 0,
  attempted_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY ix_customer_attempts_email (email, attempted_at),
  KEY ix_customer_attempts_ip (ip, attempted_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS password_reset_tokens (
  token_hash CHAR(64) NOT NULL,
  user_id INT UNSIGNED NOT NULL,
  expires_at DATETIME NOT NULL,
  used_at DATETIME NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (token_hash),
  KEY ix_password_resets_user (user_id),
  KEY ix_password_resets_expiry (expires_at, used_at),
  CONSTRAINT fk_password_resets_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS email_verification_tokens (
  token_hash CHAR(64) NOT NULL,
  user_id INT UNSIGNED NOT NULL,
  email VARCHAR(255) NOT NULL,
  expires_at DATETIME NOT NULL,
  used_at DATETIME NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (token_hash),
  KEY ix_evt_user (user_id),
  KEY ix_evt_email (email),
  KEY ix_evt_expiry (expires_at, used_at),
  CONSTRAINT fk_evt_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- 6. Carts (server-side cart persistence)
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS carts (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  token CHAR(64) NOT NULL,
  user_id INT UNSIGNED NULL,
  email VARCHAR(255) NOT NULL DEFAULT '',
  status ENUM('open','converted','expired') NOT NULL DEFAULT 'open',
  expires_at DATETIME NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  UNIQUE KEY uk_carts_token (token),
  KEY ix_carts_user (user_id),
  KEY ix_carts_status (status, updated_at),
  KEY ix_carts_expires (expires_at),
  CONSTRAINT fk_carts_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS cart_items (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  cart_id INT UNSIGNED NOT NULL,
  kind ENUM('product','accessory') NOT NULL DEFAULT 'product',
  ref VARCHAR(120) NOT NULL,
  name VARCHAR(255) NOT NULL,
  qty INT NOT NULL DEFAULT 1,
  unit_price_cents INT NOT NULL DEFAULT 0,
  meta JSON NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  UNIQUE KEY uk_cart_item (cart_id, kind, ref),
  CONSTRAINT fk_cart_items_cart FOREIGN KEY (cart_id) REFERENCES carts (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- 7. Orders, items, payments, reconciliation, refunds, fulfilment, RMA
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS orders (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  reference VARCHAR(40) NOT NULL,
  user_id INT UNSIGNED NULL,                               -- customer account that owns the order
  cart_id INT UNSIGNED NULL,                               -- originating server-side cart
  session_id VARCHAR(64) NOT NULL DEFAULT '',              -- checkout session token
  currency CHAR(3) NOT NULL DEFAULT 'USD',
  status VARCHAR(30) NOT NULL DEFAULT 'pending',           -- operational UI status: pending|confirmed|cancelled|error|shipped|delivered
  payment_status VARCHAR(20) NOT NULL DEFAULT 'unpaid',    -- unpaid|pending|authorized|paid|partial_refund|refunded|disputed|failed
  fulfillment_status VARCHAR(20) NOT NULL DEFAULT 'unfulfilled', -- unfulfilled|processing|shipped|delivered|returned|cancelled
  rx_status VARCHAR(24) NOT NULL DEFAULT 'pending',        -- not_required|pending|approved|rejected|needs_clarification|expired|revoked
  payment_method VARCHAR(40) NOT NULL DEFAULT '',
  payment_order_id VARCHAR(120) NOT NULL DEFAULT '',
  payment_capture_id VARCHAR(120) NOT NULL DEFAULT '',
  customer_name VARCHAR(200) NOT NULL DEFAULT '',
  customer_email VARCHAR(255) NOT NULL DEFAULT '',
  customer_phone VARCHAR(40) NOT NULL DEFAULT '',
  shipping_address JSON NULL,
  delivery JSON NULL,
  rx JSON NULL,
  subtotal_cents INT NOT NULL DEFAULT 0,
  discount_cents INT NOT NULL DEFAULT 0,
  shipping_cents INT NOT NULL DEFAULT 0,
  tax_cents INT NOT NULL DEFAULT 0,
  total_cents INT NOT NULL DEFAULT 0,
  coupon_code VARCHAR(40) NOT NULL DEFAULT '',
  policy_version VARCHAR(40) NOT NULL DEFAULT '',
  source VARCHAR(40) NOT NULL DEFAULT 'website',
  source_detail JSON NULL,
  notes TEXT NOT NULL,
  cancelled_at DATETIME NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  UNIQUE KEY uk_orders_reference (reference),
  KEY ix_orders_user (user_id),
  KEY ix_orders_cart (cart_id),
  KEY ix_orders_session (session_id),
  KEY ix_orders_coupon (coupon_code),
  KEY ix_orders_status (status),
  KEY ix_orders_payment_status (payment_status),
  KEY ix_orders_fulfillment (fulfillment_status),
  KEY ix_orders_rx (rx_status),
  KEY ix_orders_email (customer_email),
  KEY ix_orders_created (created_at),
  CONSTRAINT fk_orders_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT fk_orders_cart FOREIGN KEY (cart_id) REFERENCES carts (id) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS order_items (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  order_id INT UNSIGNED NOT NULL,
  kind VARCHAR(20) NOT NULL DEFAULT 'product',
  ref VARCHAR(120) NOT NULL DEFAULT '',
  name VARCHAR(255) NOT NULL,
  qty INT NOT NULL DEFAULT 1,
  unit_price_cents INT NOT NULL DEFAULT 0,
  line_total_cents INT NOT NULL DEFAULT 0,
  requires_rx TINYINT(1) NOT NULL DEFAULT 0,
  meta JSON NULL,
  KEY ix_order_items_order (order_id),
  KEY ix_order_items_ref (kind, ref),
  CONSTRAINT fk_order_items_order FOREIGN KEY (order_id) REFERENCES orders (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS coupon_redemptions (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  coupon_id INT UNSIGNED NOT NULL,
  order_id INT UNSIGNED NOT NULL,
  user_id INT UNSIGNED NULL,
  email VARCHAR(255) NOT NULL DEFAULT '',
  discount_cents INT NOT NULL DEFAULT 0,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY uk_coupon_redemption_order (order_id),
  KEY ix_coupon_redemptions_coupon (coupon_id),
  KEY ix_coupon_redemptions_user (coupon_id, user_id),
  CONSTRAINT fk_cr_coupon FOREIGN KEY (coupon_id) REFERENCES coupons (id) ON DELETE CASCADE,
  CONSTRAINT fk_cr_order FOREIGN KEY (order_id) REFERENCES orders (id) ON DELETE CASCADE,
  CONSTRAINT fk_cr_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS payment_events (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  provider VARCHAR(30) NOT NULL,
  provider_event_id VARCHAR(120) NOT NULL,
  event_type VARCHAR(80) NOT NULL DEFAULT '',
  order_reference VARCHAR(40) NOT NULL DEFAULT '',
  provider_order_id VARCHAR(120) NOT NULL DEFAULT '',
  provider_capture_id VARCHAR(120) NOT NULL DEFAULT '',
  amount_cents INT NOT NULL DEFAULT 0,
  currency VARCHAR(10) NOT NULL DEFAULT 'USD',
  processing_state ENUM('received','processed','ignored','failed') NOT NULL DEFAULT 'received',
  detail JSON NULL,
  received_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  processed_at DATETIME NULL,
  UNIQUE KEY uk_provider_event (provider, provider_event_id),
  KEY ix_payment_events_order (order_reference),
  KEY ix_payment_events_capture (provider_capture_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS manual_reconciliations (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  order_id INT UNSIGNED NOT NULL,
  bank_reference VARCHAR(120) NULL DEFAULT NULL,
  amount_cents INT NOT NULL DEFAULT 0,
  currency VARCHAR(10) NOT NULL DEFAULT 'USD',
  verified_by VARCHAR(60) NOT NULL,
  verified_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  note VARCHAR(500) NOT NULL DEFAULT '',
  KEY ix_reconcile_order (order_id),
  UNIQUE KEY uk_reconcile_bank_reference (bank_reference),
  CONSTRAINT fk_reconcile_order FOREIGN KEY (order_id) REFERENCES orders (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS refunds (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  order_id INT UNSIGNED NOT NULL,
  amount_cents INT NOT NULL DEFAULT 0,
  reason VARCHAR(500) NOT NULL DEFAULT '',
  provider_refund_id VARCHAR(120) NULL DEFAULT NULL,
  status ENUM('pending','approved','completed','failed') NOT NULL DEFAULT 'pending',
  created_by VARCHAR(60) NOT NULL DEFAULT '',
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  completed_at DATETIME NULL,
  KEY ix_refunds_order (order_id),
  UNIQUE KEY uk_refunds_provider (provider_refund_id),
  CONSTRAINT fk_refunds_order FOREIGN KEY (order_id) REFERENCES orders (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS shipments (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  order_id INT UNSIGNED NOT NULL,
  carrier VARCHAR(80) NOT NULL DEFAULT '',
  tracking_number VARCHAR(120) NULL DEFAULT NULL,
  supplier_ref VARCHAR(120) NOT NULL DEFAULT '',
  status ENUM('pending','shipped','delivered','returned') NOT NULL DEFAULT 'pending',
  shipped_at DATETIME NULL,
  delivered_at DATETIME NULL,
  created_by VARCHAR(60) NOT NULL DEFAULT '',
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  KEY ix_shipments_order (order_id),
  UNIQUE KEY uk_shipments_tracking (tracking_number),
  CONSTRAINT fk_shipments_order FOREIGN KEY (order_id) REFERENCES orders (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS rma_requests (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  order_id INT UNSIGNED NOT NULL,
  status ENUM('requested','authorized','declined','received','refunded','closed') NOT NULL DEFAULT 'requested',
  reason VARCHAR(500) NOT NULL DEFAULT '',
  decision_reason VARCHAR(500) NOT NULL DEFAULT '',
  resolved_by VARCHAR(60) NOT NULL DEFAULT '',
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  KEY ix_rma_order (order_id),
  CONSTRAINT fk_rma_order FOREIGN KEY (order_id) REFERENCES orders (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- 8. Prescription verification module (SOP section 11)
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS rx_cases (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  order_id INT UNSIGNED NOT NULL,
  order_item_id INT UNSIGNED NULL,
  status ENUM('pending','approved','rejected','needs_clarification','expired','revoked') NOT NULL DEFAULT 'pending',
  reviewer VARCHAR(60) NOT NULL DEFAULT '',
  decision_reason VARCHAR(500) NOT NULL DEFAULT '',
  submitted_at DATETIME NULL,
  decided_at DATETIME NULL,
  expires_at DATETIME NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  KEY ix_rx_cases_order (order_id),
  KEY ix_rx_cases_item (order_item_id),
  KEY ix_rx_cases_status (status),
  CONSTRAINT fk_rx_cases_order FOREIGN KEY (order_id) REFERENCES orders (id) ON DELETE CASCADE,
  CONSTRAINT fk_rx_cases_item FOREIGN KEY (order_item_id) REFERENCES order_items (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS rx_documents (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  rx_case_id BIGINT UNSIGNED NOT NULL,
  object_key VARCHAR(500) NOT NULL,
  original_name VARCHAR(255) NOT NULL DEFAULT '',
  mime_type VARCHAR(80) NOT NULL DEFAULT '',
  size_bytes BIGINT NOT NULL DEFAULT 0,
  checksum_sha256 CHAR(64) NOT NULL DEFAULT '',
  scan_status ENUM('pending','clean','infected','failed') NOT NULL DEFAULT 'pending',
  uploaded_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  expires_at DATETIME NULL,
  KEY ix_rx_docs_case (rx_case_id),
  CONSTRAINT fk_rx_docs_case FOREIGN KEY (rx_case_id) REFERENCES rx_cases (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- 9. Leads, calls and attribution (SOP section 14)
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS leads (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NULL,
  name VARCHAR(160) NOT NULL,
  email VARCHAR(255) NOT NULL DEFAULT '',
  phone VARCHAR(40) NOT NULL DEFAULT '',
  contact_preference VARCHAR(20) NOT NULL DEFAULT '',
  topic VARCHAR(120) NOT NULL DEFAULT '',
  message TEXT NOT NULL,
  product_slug VARCHAR(120) NULL,
  page_path VARCHAR(255) NOT NULL DEFAULT '',
  source VARCHAR(40) NOT NULL DEFAULT 'unknown',
  status ENUM('new','contacted','qualified','follow_up','won','lost') NOT NULL DEFAULT 'new',
  assignee VARCHAR(60) NOT NULL DEFAULT '',
  next_follow_up_at DATETIME NULL,
  consent_version VARCHAR(40) NOT NULL DEFAULT '',
  consent_at DATETIME NULL,
  linked_order_reference VARCHAR(40) NOT NULL DEFAULT '',
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  KEY ix_leads_status (status),
  KEY ix_leads_created (created_at),
  KEY ix_leads_source (source),
  KEY ix_leads_user (user_id),
  KEY ix_leads_order (linked_order_reference),
  CONSTRAINT fk_leads_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT fk_leads_product FOREIGN KEY (product_slug) REFERENCES products (slug) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS attribution_touches (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  lead_id BIGINT UNSIGNED NULL,
  order_reference VARCHAR(40) NOT NULL DEFAULT '',
  source_category ENUM('paid_google','organic','direct','referral','other_paid','unknown') NOT NULL DEFAULT 'unknown',
  utm_source VARCHAR(120) NOT NULL DEFAULT '',
  utm_medium VARCHAR(120) NOT NULL DEFAULT '',
  utm_campaign VARCHAR(160) NOT NULL DEFAULT '',
  utm_term VARCHAR(160) NOT NULL DEFAULT '',
  utm_content VARCHAR(160) NOT NULL DEFAULT '',
  referrer VARCHAR(500) NOT NULL DEFAULT '',
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY ix_attr_lead (lead_id),
  KEY ix_attr_order (order_reference),
  KEY ix_attr_source (source_category, created_at),
  CONSTRAINT fk_attr_lead FOREIGN KEY (lead_id) REFERENCES leads (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- 10. Content, reviews, settings
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS content_pages (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  slug VARCHAR(160) NOT NULL,
  title VARCHAR(255) NOT NULL,
  body LONGTEXT NOT NULL,
  status ENUM('draft','published') NOT NULL DEFAULT 'draft',
  seo_title VARCHAR(255) NOT NULL DEFAULT '',
  seo_description VARCHAR(500) NOT NULL DEFAULT '',
  noindex TINYINT(1) NOT NULL DEFAULT 0,
  updated_by VARCHAR(60) NOT NULL DEFAULT '',
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  UNIQUE KEY uk_content_slug (slug),
  KEY ix_content_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS reviews (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NULL,
  product_slug VARCHAR(120) NULL,
  author_name VARCHAR(120) NOT NULL,
  city VARCHAR(120) NOT NULL DEFAULT '',
  rating TINYINT UNSIGNED NOT NULL DEFAULT 5,
  title VARCHAR(200) NOT NULL DEFAULT '',
  body TEXT NOT NULL,
  status ENUM('pending','published','hidden') NOT NULL DEFAULT 'pending',
  is_verified TINYINT(1) NOT NULL DEFAULT 0,
  verified_order_reference VARCHAR(40) NOT NULL DEFAULT '',
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  published_at DATETIME NULL,
  KEY ix_reviews_product (product_slug, status),
  KEY ix_reviews_status (status),
  KEY ix_reviews_user (user_id),
  CONSTRAINT chk_reviews_rating CHECK (rating BETWEEN 1 AND 5),
  CONSTRAINT fk_reviews_product FOREIGN KEY (product_slug) REFERENCES products (slug) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT fk_reviews_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS settings (
  `key` VARCHAR(80) NOT NULL,
  `value` JSON NOT NULL,
  updated_by VARCHAR(60) NOT NULL DEFAULT '',
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS faqs (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  product_slug VARCHAR(120) NULL,
  question VARCHAR(500) NOT NULL,
  answer TEXT NOT NULL,
  position INT NOT NULL DEFAULT 0,
  is_published TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  KEY ix_faqs_product (product_slug, position),
  KEY ix_faqs_published (is_published, position),
  CONSTRAINT fk_faqs_product FOREIGN KEY (product_slug) REFERENCES products (slug) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS posts (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  slug VARCHAR(160) NOT NULL,
  title VARCHAR(255) NOT NULL,
  category VARCHAR(120) NOT NULL DEFAULT '',
  excerpt VARCHAR(500) NOT NULL DEFAULT '',
  body LONGTEXT NOT NULL,
  image VARCHAR(1000) NOT NULL DEFAULT '',
  read_minutes INT NOT NULL DEFAULT 5,
  status ENUM('draft','published','archived') NOT NULL DEFAULT 'draft',
  published_at DATETIME NULL,
  seo_title VARCHAR(255) NOT NULL DEFAULT '',
  seo_description VARCHAR(500) NOT NULL DEFAULT '',
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  UNIQUE KEY uk_posts_slug (slug),
  KEY ix_posts_status (status, published_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- 11. Outbox, audit log (SOP sections 21-22)
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS outbox_events (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  dedup_key VARCHAR(160) NOT NULL,
  type VARCHAR(80) NOT NULL,
  payload JSON NULL,
  status ENUM('pending','sent','failed') NOT NULL DEFAULT 'pending',
  attempts INT NOT NULL DEFAULT 0,
  next_attempt_at DATETIME NULL,
  last_error VARCHAR(500) NOT NULL DEFAULT '',
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  sent_at DATETIME NULL,
  UNIQUE KEY uk_outbox_dedup (dedup_key),
  KEY ix_outbox_status (status, next_attempt_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS audit_log (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  actor VARCHAR(60) NOT NULL DEFAULT '',
  action VARCHAR(80) NOT NULL,
  entity VARCHAR(60) NOT NULL DEFAULT '',
  entity_id VARCHAR(120) NOT NULL DEFAULT '',
  before_json JSON NULL,
  after_json JSON NULL,
  ip VARCHAR(64) NOT NULL DEFAULT '',
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY ix_audit_entity (entity, entity_id),
  KEY ix_audit_actor (actor, created_at),
  KEY ix_audit_created (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- AI Chatbot: sessions, messages, and captured leads
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `ai_chat_sessions` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `session_key` varchar(64) NOT NULL,
  `user_name` varchar(120) NOT NULL DEFAULT '',
  `user_email` varchar(190) NOT NULL DEFAULT '',
  `user_phone` varchar(40) NOT NULL DEFAULT '',
  `meta` json DEFAULT NULL,
  `status` enum('open','handoff_requested','agent','closed') NOT NULL DEFAULT 'open',
  `assigned_agent` varchar(60) DEFAULT NULL,
  `created_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  `updated_at` datetime(3) NOT NULL DEFAULT current_timestamp(3) ON UPDATE current_timestamp(3),
  `last_message_at` datetime(3) DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_ai_session_key` (`session_key`),
  KEY `ix_ai_sessions_status` (`status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS `ai_chat_messages` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `session_id` bigint(20) unsigned NOT NULL,
  `sender` enum('user','ai','agent') NOT NULL,
  `content` text NOT NULL,
  `created_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  PRIMARY KEY (`id`),
  KEY `ix_ai_messages_session` (`session_id`),
  CONSTRAINT `fk_ai_msg_session` FOREIGN KEY (`session_id`) REFERENCES `ai_chat_sessions` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS `ai_leads` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `session_key` varchar(64) NOT NULL DEFAULT '',
  `name` varchar(120) NOT NULL DEFAULT '',
  `email` varchar(190) NOT NULL DEFAULT '',
  `phone` varchar(40) NOT NULL DEFAULT '',
  `fields` json DEFAULT NULL,
  `source` varchar(40) NOT NULL DEFAULT 'chatbot',
  `created_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  PRIMARY KEY (`id`),
  KEY `ix_ai_leads_session` (`session_key`),
  KEY `ix_ai_leads_email` (`email`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ---------------------------------------------------------------------------
-- Simple IP-based API rate limiting
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `api_rate_limits` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `bucket` varchar(64) NOT NULL,
  `ip` varchar(64) NOT NULL DEFAULT '',
  `window_start` int(10) unsigned NOT NULL,
  `hits` int(10) unsigned NOT NULL DEFAULT 0,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_rate_bucket_ip_window` (`bucket`,`ip`,`window_start`),
  KEY `ix_rate_window` (`window_start`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
