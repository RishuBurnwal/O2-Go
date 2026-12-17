# O2 Go Hub — Database Schema (as-is)

- Database: `u666556624_o2gohub` (MariaDB, Hostinger)
- Snapshot: 2026-12-17T22:33:48Z
- Tables: 38
- ERD: `db/erd.mermaid`  •  Visualizer: `db/database-visualizer.html`  •  SQL: `db/schema-snapshot.sql`

## Tables

| Table | Rows | Columns | FKs |
|---|---:|---:|---:|
| `accessories` | 78 | 9 | 0 |
| `accessory_compatibility` | 124 | 2 | 2 |
| `admins` | 1 | 10 | 0 |
| `admin_login_attempts` | 0 | 5 | 0 |
| `admin_sessions` | 0 | 6 | 1 |
| `attribution_touches` | 0 | 11 | 1 |
| `audit_log` | 0 | 9 | 0 |
| `brands` | 5 | 12 | 0 |
| `carts` | 0 | 8 | 1 |
| `cart_items` | 0 | 10 | 1 |
| `content_pages` | 0 | 11 | 0 |
| `coupons` | 3 | 13 | 0 |
| `coupon_redemptions` | 0 | 7 | 3 |
| `customer_login_attempts` | 0 | 5 | 0 |
| `customer_sessions` | 0 | 6 | 1 |
| `email_verification_tokens` | 0 | 6 | 1 |
| `faqs` | 6 | 8 | 1 |
| `leads` | 0 | 19 | 2 |
| `manual_reconciliations` | 0 | 8 | 1 |
| `orders` | 0 | 32 | 2 |
| `order_items` | 0 | 10 | 1 |
| `outbox_events` | 0 | 10 | 0 |
| `password_reset_tokens` | 0 | 5 | 1 |
| `payment_events` | 0 | 13 | 0 |
| `posts` | 3 | 14 | 0 |
| `products` | 10 | 45 | 1 |
| `product_variants` | 17 | 12 | 1 |
| `refunds` | 0 | 9 | 1 |
| `reviews` | 9 | 14 | 2 |
| `rma_requests` | 0 | 8 | 1 |
| `rx_cases` | 0 | 11 | 2 |
| `rx_documents` | 0 | 10 | 1 |
| `schema_migrations` | 4 | 2 | 0 |
| `settings` | 6 | 4 | 0 |
| `shipments` | 0 | 11 | 1 |
| `spec_definitions` | 11 | 14 | 0 |
| `spec_values` | 110 | 10 | 2 |
| `users` | 0 | 13 | 0 |

## Columns + keys

### `accessories` (78 rows)

| Column | Type | Null | Key | Default | Extra |
|---|---|---|---|---|---|
| `id` | `varchar(120)` | NO | PRI | NULL |  |
| `name` | `varchar(255)` | NO |  | NULL |  |
| `price` | `decimal(10,2)` | NO |  | 0.00 |  |
| `image` | `varchar(1000)` | NO |  | '' |  |
| `note` | `text` | NO |  | NULL |  |
| `is_published` | `tinyint(1)` | NO |  | 1 |  |
| `position` | `int(11)` | NO | MUL | 0 |  |
| `created_at` | `datetime(3)` | NO |  | current_timestamp(3) |  |
| `updated_at` | `datetime(3)` | NO |  | current_timestamp(3) | on update current_timestamp(3) |

**Indexes:** `ix_accessories_position` (position), `PRIMARY` (id) [UNIQUE]

### `accessory_compatibility` (124 rows)

| Column | Type | Null | Key | Default | Extra |
|---|---|---|---|---|---|
| `accessory_id` | `varchar(120)` | NO | PRI | NULL |  |
| `product_slug` | `varchar(120)` | NO | PRI | NULL |  |

**Indexes:** `ix_compat_product` (product_slug), `PRIMARY` (accessory_id,product_slug) [UNIQUE]

**Foreign keys:** `accessory_id` → `accessories.id`, `product_slug` → `products.slug`

### `admins` (1 rows)

| Column | Type | Null | Key | Default | Extra |
|---|---|---|---|---|---|
| `username` | `varchar(60)` | NO | PRI | NULL |  |
| `password_hash` | `varchar(255)` | NO |  | NULL |  |
| `salt` | `varchar(64)` | NO |  | NULL |  |
| `role` | `enum('owner','admin','catalog','support','finance','rx_reviewer','fulfillment','analytics')` | NO |  | 'owner' |  |
| `is_active` | `tinyint(1)` | NO |  | 1 |  |
| `created_at` | `datetime(3)` | NO |  | current_timestamp(3) |  |
| `updated_at` | `datetime(3)` | NO |  | current_timestamp(3) | on update current_timestamp(3) |
| `last_login_at` | `datetime` | YES |  | NULL |  |
| `failed_login_count` | `int(10) unsigned` | NO |  | 0 |  |
| `locked_until` | `datetime` | YES |  | NULL |  |

**Indexes:** `PRIMARY` (username) [UNIQUE]

### `admin_login_attempts` (0 rows)

| Column | Type | Null | Key | Default | Extra |
|---|---|---|---|---|---|
| `id` | `int(10) unsigned` | NO | PRI | NULL | auto_increment |
| `username` | `varchar(60)` | NO | MUL | NULL |  |
| `ip` | `varchar(64)` | NO | MUL | '' |  |
| `success` | `tinyint(1)` | NO |  | 0 |  |
| `attempted_at` | `datetime(3)` | NO |  | current_timestamp(3) |  |

**Indexes:** `ix_login_attempts` (username,attempted_at), `ix_login_attempts_ip` (ip,attempted_at), `PRIMARY` (id) [UNIQUE]

### `admin_sessions` (0 rows)

| Column | Type | Null | Key | Default | Extra |
|---|---|---|---|---|---|
| `token` | `varchar(128)` | NO | PRI | NULL |  |
| `username` | `varchar(60)` | NO | MUL | NULL |  |
| `expires_at` | `bigint(20)` | NO | MUL | NULL |  |
| `ip` | `varchar(64)` | NO |  | '' |  |
| `user_agent` | `varchar(255)` | NO |  | '' |  |
| `created_at` | `datetime(3)` | NO |  | current_timestamp(3) |  |

**Indexes:** `ix_sessions_expires` (expires_at), `ix_sessions_user` (username), `PRIMARY` (token) [UNIQUE]

**Foreign keys:** `username` → `admins.username`

### `attribution_touches` (0 rows)

| Column | Type | Null | Key | Default | Extra |
|---|---|---|---|---|---|
| `id` | `bigint(20) unsigned` | NO | PRI | NULL | auto_increment |
| `lead_id` | `bigint(20) unsigned` | YES | MUL | NULL |  |
| `order_reference` | `varchar(40)` | NO | MUL | '' |  |
| `source_category` | `enum('paid_google','organic','direct','referral','other_paid','unknown')` | NO | MUL | 'unknown' |  |
| `utm_source` | `varchar(120)` | NO |  | '' |  |
| `utm_medium` | `varchar(120)` | NO |  | '' |  |
| `utm_campaign` | `varchar(160)` | NO |  | '' |  |
| `utm_term` | `varchar(160)` | NO |  | '' |  |
| `utm_content` | `varchar(160)` | NO |  | '' |  |
| `referrer` | `varchar(500)` | NO |  | '' |  |
| `created_at` | `datetime(3)` | NO |  | current_timestamp(3) |  |

**Indexes:** `ix_attr_lead` (lead_id), `ix_attr_order` (order_reference), `ix_attr_source` (source_category,created_at), `PRIMARY` (id) [UNIQUE]

**Foreign keys:** `lead_id` → `leads.id`

### `audit_log` (0 rows)

| Column | Type | Null | Key | Default | Extra |
|---|---|---|---|---|---|
| `id` | `bigint(20) unsigned` | NO | PRI | NULL | auto_increment |
| `actor` | `varchar(60)` | NO | MUL | '' |  |
| `action` | `varchar(80)` | NO |  | NULL |  |
| `entity` | `varchar(60)` | NO | MUL | '' |  |
| `entity_id` | `varchar(120)` | NO |  | '' |  |
| `before_json` | `longtext` | YES |  | NULL |  |
| `after_json` | `longtext` | YES |  | NULL |  |
| `ip` | `varchar(64)` | NO |  | '' |  |
| `created_at` | `datetime(3)` | NO | MUL | current_timestamp(3) |  |

**Indexes:** `ix_audit_actor` (actor,created_at), `ix_audit_created` (created_at), `ix_audit_entity` (entity,entity_id), `PRIMARY` (id) [UNIQUE]

### `brands` (5 rows)

| Column | Type | Null | Key | Default | Extra |
|---|---|---|---|---|---|
| `id` | `int(10) unsigned` | NO | PRI | NULL | auto_increment |
| `slug` | `varchar(80)` | NO | UNI | NULL |  |
| `name` | `varchar(120)` | NO |  | NULL |  |
| `line` | `varchar(255)` | NO |  | '' |  |
| `about` | `text` | NO |  | NULL |  |
| `founded` | `varchar(10)` | NO |  | '' |  |
| `flagship` | `varchar(120)` | NO |  | '' |  |
| `logo` | `varchar(500)` | NO |  | '' |  |
| `position` | `int(11)` | NO |  | 0 |  |
| `is_published` | `tinyint(1)` | NO | MUL | 1 |  |
| `created_at` | `datetime(3)` | NO |  | current_timestamp(3) |  |
| `updated_at` | `datetime(3)` | NO |  | current_timestamp(3) | on update current_timestamp(3) |

**Indexes:** `ix_brands_published` (is_published,position), `PRIMARY` (id) [UNIQUE], `uk_brands_slug` (slug) [UNIQUE]

### `carts` (0 rows)

| Column | Type | Null | Key | Default | Extra |
|---|---|---|---|---|---|
| `id` | `int(10) unsigned` | NO | PRI | NULL | auto_increment |
| `token` | `char(64)` | NO | UNI | NULL |  |
| `email` | `varchar(255)` | NO |  | '' |  |
| `status` | `enum('open','converted','expired')` | NO | MUL | 'open' |  |
| `expires_at` | `datetime` | YES | MUL | NULL |  |
| `created_at` | `datetime(3)` | NO |  | current_timestamp(3) |  |
| `updated_at` | `datetime(3)` | NO |  | current_timestamp(3) | on update current_timestamp(3) |
| `user_id` | `int(10) unsigned` | YES | MUL | NULL |  |

**Indexes:** `ix_carts_expires` (expires_at), `ix_carts_status` (status,updated_at), `ix_carts_user` (user_id), `PRIMARY` (id) [UNIQUE], `uk_carts_token` (token) [UNIQUE]

**Foreign keys:** `user_id` → `users.id`

### `cart_items` (0 rows)

| Column | Type | Null | Key | Default | Extra |
|---|---|---|---|---|---|
| `id` | `int(10) unsigned` | NO | PRI | NULL | auto_increment |
| `cart_id` | `int(10) unsigned` | NO | MUL | NULL |  |
| `kind` | `enum('product','accessory')` | NO |  | 'product' |  |
| `ref` | `varchar(120)` | NO |  | NULL |  |
| `name` | `varchar(255)` | NO |  | NULL |  |
| `qty` | `int(11)` | NO |  | 1 |  |
| `unit_price_cents` | `int(11)` | NO |  | 0 |  |
| `meta` | `longtext` | YES |  | NULL |  |
| `created_at` | `datetime(3)` | NO |  | current_timestamp(3) |  |
| `updated_at` | `datetime(3)` | NO |  | current_timestamp(3) | on update current_timestamp(3) |

**Indexes:** `ix_cart_items_cart` (cart_id), `PRIMARY` (id) [UNIQUE], `uk_cart_item` (cart_id,kind,ref) [UNIQUE]

**Foreign keys:** `cart_id` → `carts.id`

### `content_pages` (0 rows)

| Column | Type | Null | Key | Default | Extra |
|---|---|---|---|---|---|
| `id` | `int(10) unsigned` | NO | PRI | NULL | auto_increment |
| `slug` | `varchar(160)` | NO | UNI | NULL |  |
| `title` | `varchar(255)` | NO |  | NULL |  |
| `body` | `longtext` | NO |  | NULL |  |
| `status` | `enum('draft','published')` | NO | MUL | 'draft' |  |
| `seo_title` | `varchar(255)` | NO |  | '' |  |
| `seo_description` | `varchar(500)` | NO |  | '' |  |
| `noindex` | `tinyint(1)` | NO |  | 0 |  |
| `updated_by` | `varchar(60)` | NO |  | '' |  |
| `created_at` | `datetime(3)` | NO |  | current_timestamp(3) |  |
| `updated_at` | `datetime(3)` | NO |  | current_timestamp(3) | on update current_timestamp(3) |

**Indexes:** `ix_content_status` (status), `PRIMARY` (id) [UNIQUE], `uk_content_slug` (slug) [UNIQUE]

### `coupons` (3 rows)

| Column | Type | Null | Key | Default | Extra |
|---|---|---|---|---|---|
| `id` | `int(10) unsigned` | NO | PRI | NULL | auto_increment |
| `code` | `varchar(40)` | NO | UNI | NULL |  |
| `kind` | `enum('percent','fixed')` | NO |  | 'percent' |  |
| `value` | `decimal(10,2)` | NO |  | 0.00 |  |
| `min_subtotal_cents` | `int(11)` | NO |  | 0 |  |
| `max_discount_cents` | `int(11)` | YES |  | NULL |  |
| `starts_at` | `datetime` | YES |  | NULL |  |
| `ends_at` | `datetime` | YES |  | NULL |  |
| `usage_limit` | `int(11)` | YES |  | NULL |  |
| `used_count` | `int(11)` | NO |  | 0 |  |
| `is_active` | `tinyint(1)` | NO | MUL | 1 |  |
| `created_at` | `datetime(3)` | NO |  | current_timestamp(3) |  |
| `updated_at` | `datetime(3)` | NO |  | current_timestamp(3) | on update current_timestamp(3) |

**Indexes:** `ix_coupons_active` (is_active,starts_at,ends_at), `PRIMARY` (id) [UNIQUE], `uk_coupons_code` (code) [UNIQUE]

### `coupon_redemptions` (0 rows)

| Column | Type | Null | Key | Default | Extra |
|---|---|---|---|---|---|
| `id` | `bigint(20) unsigned` | NO | PRI | NULL | auto_increment |
| `coupon_id` | `int(10) unsigned` | NO | MUL | NULL |  |
| `order_id` | `int(10) unsigned` | NO | UNI | NULL |  |
| `user_id` | `int(10) unsigned` | YES | MUL | NULL |  |
| `email` | `varchar(255)` | NO |  | '' |  |
| `discount_cents` | `int(11)` | NO |  | 0 |  |
| `created_at` | `datetime(3)` | NO |  | current_timestamp(3) |  |

**Indexes:** `fk_cr_user` (user_id), `ix_coupon_redemptions_coupon` (coupon_id), `ix_coupon_redemptions_user` (coupon_id,user_id), `PRIMARY` (id) [UNIQUE], `uk_coupon_redemption_order` (order_id) [UNIQUE]

**Foreign keys:** `coupon_id` → `coupons.id`, `order_id` → `orders.id`, `user_id` → `users.id`

### `customer_login_attempts` (0 rows)

| Column | Type | Null | Key | Default | Extra |
|---|---|---|---|---|---|
| `id` | `int(10) unsigned` | NO | PRI | NULL | auto_increment |
| `email` | `varchar(255)` | NO | MUL | '' |  |
| `ip` | `varchar(64)` | NO | MUL | '' |  |
| `success` | `tinyint(1)` | NO |  | 0 |  |
| `attempted_at` | `datetime(3)` | NO |  | current_timestamp(3) |  |

**Indexes:** `ix_customer_attempts_email` (email,attempted_at), `ix_customer_attempts_ip` (ip,attempted_at), `PRIMARY` (id) [UNIQUE]

### `customer_sessions` (0 rows)

| Column | Type | Null | Key | Default | Extra |
|---|---|---|---|---|---|
| `token` | `varchar(128)` | NO | PRI | NULL |  |
| `user_id` | `int(10) unsigned` | NO | MUL | NULL |  |
| `expires_at` | `bigint(20)` | NO | MUL | NULL |  |
| `ip` | `varchar(64)` | NO |  | '' |  |
| `user_agent` | `varchar(255)` | NO |  | '' |  |
| `created_at` | `datetime(3)` | NO |  | current_timestamp(3) |  |

**Indexes:** `ix_customer_sessions_expires` (expires_at), `ix_customer_sessions_user` (user_id), `PRIMARY` (token) [UNIQUE]

**Foreign keys:** `user_id` → `users.id`

### `email_verification_tokens` (0 rows)

| Column | Type | Null | Key | Default | Extra |
|---|---|---|---|---|---|
| `token_hash` | `char(64)` | NO | PRI | NULL |  |
| `user_id` | `int(10) unsigned` | NO | MUL | NULL |  |
| `email` | `varchar(255)` | NO | MUL | NULL |  |
| `expires_at` | `datetime` | NO | MUL | NULL |  |
| `used_at` | `datetime` | YES |  | NULL |  |
| `created_at` | `datetime(3)` | NO |  | current_timestamp(3) |  |

**Indexes:** `ix_evt_email` (email), `ix_evt_expiry` (expires_at,used_at), `ix_evt_user` (user_id), `PRIMARY` (token_hash) [UNIQUE]

**Foreign keys:** `user_id` → `users.id`

### `faqs` (6 rows)

| Column | Type | Null | Key | Default | Extra |
|---|---|---|---|---|---|
| `id` | `int(10) unsigned` | NO | PRI | NULL | auto_increment |
| `product_slug` | `varchar(120)` | YES | MUL | NULL |  |
| `question` | `varchar(500)` | NO |  | NULL |  |
| `answer` | `text` | NO |  | NULL |  |
| `position` | `int(11)` | NO |  | 0 |  |
| `is_published` | `tinyint(1)` | NO | MUL | 1 |  |
| `created_at` | `datetime(3)` | NO |  | current_timestamp(3) |  |
| `updated_at` | `datetime(3)` | NO |  | current_timestamp(3) | on update current_timestamp(3) |

**Indexes:** `ix_faqs_product` (product_slug,position), `ix_faqs_published` (is_published,position), `PRIMARY` (id) [UNIQUE]

**Foreign keys:** `product_slug` → `products.slug`

### `leads` (0 rows)

| Column | Type | Null | Key | Default | Extra |
|---|---|---|---|---|---|
| `id` | `bigint(20) unsigned` | NO | PRI | NULL | auto_increment |
| `name` | `varchar(160)` | NO |  | NULL |  |
| `email` | `varchar(255)` | NO |  | '' |  |
| `phone` | `varchar(40)` | NO |  | '' |  |
| `contact_preference` | `varchar(20)` | NO |  | '' |  |
| `topic` | `varchar(120)` | NO |  | '' |  |
| `message` | `text` | NO |  | NULL |  |
| `product_slug` | `varchar(120)` | YES | MUL | NULL |  |
| `page_path` | `varchar(255)` | NO |  | '' |  |
| `source` | `varchar(40)` | NO | MUL | 'unknown' |  |
| `status` | `enum('new','contacted','qualified','follow_up','won','lost')` | NO | MUL | 'new' |  |
| `assignee` | `varchar(60)` | NO |  | '' |  |
| `next_follow_up_at` | `datetime` | YES |  | NULL |  |
| `consent_version` | `varchar(40)` | NO |  | '' |  |
| `consent_at` | `datetime` | YES |  | NULL |  |
| `linked_order_reference` | `varchar(40)` | NO | MUL | '' |  |
| `created_at` | `datetime(3)` | NO | MUL | current_timestamp(3) |  |
| `updated_at` | `datetime(3)` | NO |  | current_timestamp(3) | on update current_timestamp(3) |
| `user_id` | `int(10) unsigned` | YES | MUL | NULL |  |

**Indexes:** `fk_leads_product` (product_slug), `ix_leads_created` (created_at), `ix_leads_order` (linked_order_reference), `ix_leads_source` (source), `ix_leads_status` (status), `ix_leads_user` (user_id), `PRIMARY` (id) [UNIQUE]

**Foreign keys:** `product_slug` → `products.slug`, `user_id` → `users.id`

### `manual_reconciliations` (0 rows)

| Column | Type | Null | Key | Default | Extra |
|---|---|---|---|---|---|
| `id` | `bigint(20) unsigned` | NO | PRI | NULL | auto_increment |
| `order_id` | `int(10) unsigned` | NO | MUL | NULL |  |
| `bank_reference` | `varchar(120)` | YES |  | NULL |  |
| `amount_cents` | `int(11)` | NO |  | 0 |  |
| `currency` | `varchar(10)` | NO |  | 'USD' |  |
| `verified_by` | `varchar(60)` | NO |  | NULL |  |
| `verified_at` | `datetime(3)` | NO |  | current_timestamp(3) |  |
| `note` | `varchar(500)` | NO |  | '' |  |

**Indexes:** `ix_reconcile_order` (order_id), `PRIMARY` (id) [UNIQUE]

**Foreign keys:** `order_id` → `orders.id`

### `orders` (0 rows)

| Column | Type | Null | Key | Default | Extra |
|---|---|---|---|---|---|
| `id` | `int(10) unsigned` | NO | PRI | NULL | auto_increment |
| `reference` | `varchar(40)` | NO | UNI | NULL |  |
| `status` | `varchar(30)` | NO | MUL | 'pending' |  |
| `payment_status` | `varchar(20)` | NO | MUL | 'unpaid' |  |
| `fulfillment_status` | `varchar(20)` | NO | MUL | 'unfulfilled' |  |
| `rx_status` | `varchar(24)` | NO | MUL | 'pending' |  |
| `payment_method` | `varchar(40)` | NO |  | '' |  |
| `payment_order_id` | `varchar(120)` | NO |  | '' |  |
| `payment_capture_id` | `varchar(120)` | NO |  | '' |  |
| `customer_name` | `varchar(200)` | NO |  | '' |  |
| `customer_email` | `varchar(255)` | NO | MUL | '' |  |
| `customer_phone` | `varchar(40)` | NO |  | '' |  |
| `shipping_address` | `longtext` | YES |  | NULL |  |
| `delivery` | `longtext` | YES |  | NULL |  |
| `rx` | `longtext` | YES |  | NULL |  |
| `subtotal_cents` | `int(11)` | NO |  | 0 |  |
| `discount_cents` | `int(11)` | NO |  | 0 |  |
| `shipping_cents` | `int(11)` | NO |  | 0 |  |
| `tax_cents` | `int(11)` | NO |  | 0 |  |
| `total_cents` | `int(11)` | NO |  | 0 |  |
| `coupon_code` | `varchar(40)` | NO | MUL | '' |  |
| `policy_version` | `varchar(40)` | NO |  | '' |  |
| `source` | `varchar(40)` | NO |  | 'website' |  |
| `source_detail` | `longtext` | YES |  | NULL |  |
| `notes` | `text` | NO |  | NULL |  |
| `created_at` | `datetime(3)` | NO | MUL | current_timestamp(3) |  |
| `updated_at` | `datetime(3)` | NO |  | current_timestamp(3) | on update current_timestamp(3) |
| `user_id` | `int(10) unsigned` | YES | MUL | NULL |  |
| `cart_id` | `int(10) unsigned` | YES | MUL | NULL |  |
| `session_id` | `varchar(64)` | NO | MUL | '' |  |
| `currency` | `char(3)` | NO |  | 'USD' |  |
| `cancelled_at` | `datetime` | YES |  | NULL |  |

**Indexes:** `ix_orders_cart` (cart_id), `ix_orders_coupon` (coupon_code), `ix_orders_created` (created_at), `ix_orders_email` (customer_email), `ix_orders_fulfillment` (fulfillment_status), `ix_orders_payment_status` (payment_status), `ix_orders_rx` (rx_status), `ix_orders_session` (session_id), `ix_orders_status` (status), `ix_orders_user` (user_id), `PRIMARY` (id) [UNIQUE], `uk_orders_reference` (reference) [UNIQUE]

**Foreign keys:** `cart_id` → `carts.id`, `user_id` → `users.id`

### `order_items` (0 rows)

| Column | Type | Null | Key | Default | Extra |
|---|---|---|---|---|---|
| `id` | `int(10) unsigned` | NO | PRI | NULL | auto_increment |
| `order_id` | `int(10) unsigned` | NO | MUL | NULL |  |
| `kind` | `varchar(20)` | NO | MUL | 'product' |  |
| `ref` | `varchar(120)` | NO |  | '' |  |
| `name` | `varchar(255)` | NO |  | NULL |  |
| `qty` | `int(11)` | NO |  | 1 |  |
| `unit_price_cents` | `int(11)` | NO |  | 0 |  |
| `line_total_cents` | `int(11)` | NO |  | 0 |  |
| `requires_rx` | `tinyint(1)` | NO |  | 0 |  |
| `meta` | `longtext` | YES |  | NULL |  |

**Indexes:** `ix_order_items_order` (order_id), `ix_order_items_ref` (kind,ref), `PRIMARY` (id) [UNIQUE]

**Foreign keys:** `order_id` → `orders.id`

### `outbox_events` (0 rows)

| Column | Type | Null | Key | Default | Extra |
|---|---|---|---|---|---|
| `id` | `bigint(20) unsigned` | NO | PRI | NULL | auto_increment |
| `dedup_key` | `varchar(160)` | NO | UNI | NULL |  |
| `type` | `varchar(80)` | NO |  | NULL |  |
| `payload` | `longtext` | YES |  | NULL |  |
| `status` | `enum('pending','sent','failed')` | NO | MUL | 'pending' |  |
| `attempts` | `int(11)` | NO |  | 0 |  |
| `next_attempt_at` | `datetime` | YES |  | NULL |  |
| `last_error` | `varchar(500)` | NO |  | '' |  |
| `created_at` | `datetime(3)` | NO |  | current_timestamp(3) |  |
| `sent_at` | `datetime` | YES |  | NULL |  |

**Indexes:** `ix_outbox_status` (status,next_attempt_at), `PRIMARY` (id) [UNIQUE], `uk_outbox_dedup` (dedup_key) [UNIQUE]

### `password_reset_tokens` (0 rows)

| Column | Type | Null | Key | Default | Extra |
|---|---|---|---|---|---|
| `token_hash` | `char(64)` | NO | PRI | NULL |  |
| `user_id` | `int(10) unsigned` | NO | MUL | NULL |  |
| `expires_at` | `datetime` | NO | MUL | NULL |  |
| `used_at` | `datetime` | YES |  | NULL |  |
| `created_at` | `datetime(3)` | NO |  | current_timestamp(3) |  |

**Indexes:** `ix_password_resets_expiry` (expires_at,used_at), `ix_password_resets_user` (user_id), `PRIMARY` (token_hash) [UNIQUE]

**Foreign keys:** `user_id` → `users.id`

### `payment_events` (0 rows)

| Column | Type | Null | Key | Default | Extra |
|---|---|---|---|---|---|
| `id` | `bigint(20) unsigned` | NO | PRI | NULL | auto_increment |
| `provider` | `varchar(30)` | NO | MUL | NULL |  |
| `provider_event_id` | `varchar(120)` | NO |  | NULL |  |
| `event_type` | `varchar(80)` | NO |  | '' |  |
| `order_reference` | `varchar(40)` | NO | MUL | '' |  |
| `provider_order_id` | `varchar(120)` | NO |  | '' |  |
| `provider_capture_id` | `varchar(120)` | NO | MUL | '' |  |
| `amount_cents` | `int(11)` | NO |  | 0 |  |
| `currency` | `varchar(10)` | NO |  | 'USD' |  |
| `processing_state` | `enum('received','processed','ignored','failed')` | NO |  | 'received' |  |
| `detail` | `longtext` | YES |  | NULL |  |
| `received_at` | `datetime(3)` | NO |  | current_timestamp(3) |  |
| `processed_at` | `datetime` | YES |  | NULL |  |

**Indexes:** `ix_payment_events_capture` (provider_capture_id), `ix_payment_events_order` (order_reference), `PRIMARY` (id) [UNIQUE], `uk_provider_event` (provider,provider_event_id) [UNIQUE]

### `posts` (3 rows)

| Column | Type | Null | Key | Default | Extra |
|---|---|---|---|---|---|
| `id` | `int(10) unsigned` | NO | PRI | NULL | auto_increment |
| `slug` | `varchar(160)` | NO | UNI | NULL |  |
| `title` | `varchar(255)` | NO |  | NULL |  |
| `category` | `varchar(120)` | NO |  | '' |  |
| `excerpt` | `varchar(500)` | NO |  | '' |  |
| `body` | `longtext` | NO |  | NULL |  |
| `image` | `varchar(1000)` | NO |  | '' |  |
| `read_minutes` | `int(11)` | NO |  | 5 |  |
| `status` | `enum('draft','published','archived')` | NO | MUL | 'draft' |  |
| `published_at` | `datetime` | YES |  | NULL |  |
| `seo_title` | `varchar(255)` | NO |  | '' |  |
| `seo_description` | `varchar(500)` | NO |  | '' |  |
| `created_at` | `datetime(3)` | NO |  | current_timestamp(3) |  |
| `updated_at` | `datetime(3)` | NO |  | current_timestamp(3) | on update current_timestamp(3) |

**Indexes:** `ix_posts_status` (status,published_at), `PRIMARY` (id) [UNIQUE], `uk_posts_slug` (slug) [UNIQUE]

### `products` (10 rows)

| Column | Type | Null | Key | Default | Extra |
|---|---|---|---|---|---|
| `slug` | `varchar(120)` | NO | PRI | NULL |  |
| `name` | `varchar(255)` | NO |  | NULL |  |
| `brand` | `varchar(80)` | NO | MUL | NULL |  |
| `type` | `varchar(20)` | NO |  | 'Portable' |  |
| `price` | `decimal(10,2)` | NO |  | 0.00 |  |
| `list_price` | `decimal(10,2)` | YES |  | NULL |  |
| `sale_price` | `decimal(10,2)` | YES |  | NULL |  |
| `price_effective_from` | `datetime` | YES |  | NULL |  |
| `price_effective_to` | `datetime` | YES |  | NULL |  |
| `image` | `varchar(1000)` | NO |  | '' |  |
| `gallery` | `longtext` | YES |  | NULL |  |
| `tagline` | `varchar(500)` | NO |  | '' |  |
| `short` | `text` | NO |  | NULL |  |
| `description` | `text` | YES |  | NULL |  |
| `weight` | `decimal(8,2)` | NO |  | 0.00 |  |
| `settings` | `varchar(120)` | NO |  | '' |  |
| `max_setting` | `int(11)` | NO |  | 0 |  |
| `battery` | `varchar(120)` | NO |  | '' |  |
| `battery_hours` | `decimal(6,2)` | NO |  | 0.00 |  |
| `warranty` | `varchar(255)` | NO |  | '' |  |
| `noise` | `varchar(120)` | NO |  | '' |  |
| `faa` | `tinyint(1)` | NO |  | 0 |  |
| `sku` | `varchar(64)` | YES | UNI | NULL |  |
| `delivery` | `varchar(255)` | NO |  | '' |  |
| `dimensions` | `varchar(255)` | NO |  | '' |  |
| `best_for` | `longtext` | YES |  | NULL |  |
| `included` | `longtext` | YES |  | NULL |  |
| `status` | `enum('draft','published','archived')` | NO | MUL | 'published' |  |
| `requires_rx` | `tinyint(1)` | NO |  | 1 |  |
| `inventory_behavior` | `enum('supplier_on_demand','in_stock','backorder')` | NO |  | 'supplier_on_demand' |  |
| `stock_status` | `enum('available','lead_time','backorder','unavailable')` | NO |  | 'available' |  |
| `purchase_limit` | `int(11)` | YES |  | NULL |  |
| `supplier_ref` | `varchar(120)` | NO |  | '' |  |
| `supplier_cost` | `decimal(10,2)` | YES |  | NULL |  |
| `supplier_confirmed_at` | `datetime` | YES |  | NULL |  |
| `supplier_confirmation_expires_at` | `datetime` | YES |  | NULL |  |
| `gtin` | `varchar(32)` | NO |  | '' |  |
| `mpn` | `varchar(64)` | NO |  | '' |  |
| `seo_title` | `varchar(255)` | NO |  | '' |  |
| `seo_description` | `varchar(500)` | NO |  | '' |  |
| `canonical_policy` | `varchar(40)` | NO |  | 'self' |  |
| `index_status` | `enum('index','noindex')` | NO |  | 'index' |  |
| `position` | `int(11)` | NO |  | 0 |  |
| `created_at` | `datetime(3)` | NO |  | current_timestamp(3) |  |
| `updated_at` | `datetime(3)` | NO |  | current_timestamp(3) | on update current_timestamp(3) |

**Indexes:** `ix_products_brand` (brand), `ix_products_status` (status,position), `PRIMARY` (slug) [UNIQUE], `uk_products_sku` (sku) [UNIQUE]

**Foreign keys:** `brand` → `brands.slug`

### `product_variants` (17 rows)

| Column | Type | Null | Key | Default | Extra |
|---|---|---|---|---|---|
| `id` | `int(10) unsigned` | NO | PRI | NULL | auto_increment |
| `product_slug` | `varchar(120)` | NO | MUL | NULL |  |
| `variant_code` | `varchar(80)` | NO |  | NULL |  |
| `label` | `varchar(160)` | NO |  | NULL |  |
| `price` | `decimal(10,2)` | NO |  | 0.00 |  |
| `list_price` | `decimal(10,2)` | YES |  | NULL |  |
| `sku` | `varchar(64)` | YES | MUL | NULL |  |
| `stock_status` | `enum('in_stock','out_of_stock','backorder')` | NO |  | 'in_stock' |  |
| `is_active` | `tinyint(1)` | NO |  | 1 |  |
| `position` | `int(11)` | NO |  | 0 |  |
| `created_at` | `datetime(3)` | NO |  | current_timestamp(3) |  |
| `updated_at` | `datetime(3)` | NO |  | current_timestamp(3) | on update current_timestamp(3) |

**Indexes:** `ix_variants_product` (product_slug,position), `ix_variants_sku` (sku), `PRIMARY` (id) [UNIQUE], `uk_variant_code` (product_slug,variant_code) [UNIQUE]

**Foreign keys:** `product_slug` → `products.slug`

### `refunds` (0 rows)

| Column | Type | Null | Key | Default | Extra |
|---|---|---|---|---|---|
| `id` | `bigint(20) unsigned` | NO | PRI | NULL | auto_increment |
| `order_id` | `int(10) unsigned` | NO | MUL | NULL |  |
| `amount_cents` | `int(11)` | NO |  | 0 |  |
| `reason` | `varchar(500)` | NO |  | '' |  |
| `provider_refund_id` | `varchar(120)` | YES |  | NULL |  |
| `status` | `enum('pending','approved','completed','failed')` | NO |  | 'pending' |  |
| `created_by` | `varchar(60)` | NO |  | '' |  |
| `created_at` | `datetime(3)` | NO |  | current_timestamp(3) |  |
| `completed_at` | `datetime` | YES |  | NULL |  |

**Indexes:** `ix_refunds_order` (order_id), `PRIMARY` (id) [UNIQUE]

**Foreign keys:** `order_id` → `orders.id`

### `reviews` (9 rows)

| Column | Type | Null | Key | Default | Extra |
|---|---|---|---|---|---|
| `id` | `bigint(20) unsigned` | NO | PRI | NULL | auto_increment |
| `product_slug` | `varchar(120)` | YES | MUL | NULL |  |
| `author_name` | `varchar(120)` | NO |  | NULL |  |
| `rating` | `tinyint(3) unsigned` | NO |  | 5 |  |
| `title` | `varchar(200)` | NO |  | '' |  |
| `body` | `text` | NO |  | NULL |  |
| `status` | `enum('pending','published','hidden')` | NO | MUL | 'pending' |  |
| `verified_order_reference` | `varchar(40)` | NO |  | '' |  |
| `created_at` | `datetime(3)` | NO |  | current_timestamp(3) |  |
| `published_at` | `datetime` | YES |  | NULL |  |
| `user_id` | `int(10) unsigned` | YES | MUL | NULL |  |
| `city` | `varchar(120)` | NO |  | '' |  |
| `is_verified` | `tinyint(1)` | NO |  | 0 |  |
| `updated_at` | `datetime(3)` | NO |  | current_timestamp(3) | on update current_timestamp(3) |

**Indexes:** `ix_reviews_product` (product_slug,status), `ix_reviews_status` (status), `ix_reviews_user` (user_id), `PRIMARY` (id) [UNIQUE]

**Foreign keys:** `product_slug` → `products.slug`, `user_id` → `users.id`

### `rma_requests` (0 rows)

| Column | Type | Null | Key | Default | Extra |
|---|---|---|---|---|---|
| `id` | `bigint(20) unsigned` | NO | PRI | NULL | auto_increment |
| `order_id` | `int(10) unsigned` | NO | MUL | NULL |  |
| `status` | `enum('requested','authorized','declined','received','refunded','closed')` | NO |  | 'requested' |  |
| `reason` | `varchar(500)` | NO |  | '' |  |
| `decision_reason` | `varchar(500)` | NO |  | '' |  |
| `resolved_by` | `varchar(60)` | NO |  | '' |  |
| `created_at` | `datetime(3)` | NO |  | current_timestamp(3) |  |
| `updated_at` | `datetime(3)` | NO |  | current_timestamp(3) | on update current_timestamp(3) |

**Indexes:** `ix_rma_order` (order_id), `PRIMARY` (id) [UNIQUE]

**Foreign keys:** `order_id` → `orders.id`

### `rx_cases` (0 rows)

| Column | Type | Null | Key | Default | Extra |
|---|---|---|---|---|---|
| `id` | `bigint(20) unsigned` | NO | PRI | NULL | auto_increment |
| `order_id` | `int(10) unsigned` | NO | MUL | NULL |  |
| `order_item_id` | `int(10) unsigned` | YES | MUL | NULL |  |
| `status` | `enum('pending','approved','rejected','needs_clarification','expired','revoked')` | NO | MUL | 'pending' |  |
| `reviewer` | `varchar(60)` | NO |  | '' |  |
| `decision_reason` | `varchar(500)` | NO |  | '' |  |
| `submitted_at` | `datetime` | YES |  | NULL |  |
| `decided_at` | `datetime` | YES |  | NULL |  |
| `expires_at` | `datetime` | YES |  | NULL |  |
| `created_at` | `datetime(3)` | NO |  | current_timestamp(3) |  |
| `updated_at` | `datetime(3)` | NO |  | current_timestamp(3) | on update current_timestamp(3) |

**Indexes:** `ix_rx_cases_item` (order_item_id), `ix_rx_cases_order` (order_id), `ix_rx_cases_status` (status), `PRIMARY` (id) [UNIQUE]

**Foreign keys:** `order_item_id` → `order_items.id`, `order_id` → `orders.id`

### `rx_documents` (0 rows)

| Column | Type | Null | Key | Default | Extra |
|---|---|---|---|---|---|
| `id` | `bigint(20) unsigned` | NO | PRI | NULL | auto_increment |
| `rx_case_id` | `bigint(20) unsigned` | NO | MUL | NULL |  |
| `object_key` | `varchar(500)` | NO |  | NULL |  |
| `original_name` | `varchar(255)` | NO |  | '' |  |
| `mime_type` | `varchar(80)` | NO |  | '' |  |
| `size_bytes` | `bigint(20)` | NO |  | 0 |  |
| `checksum_sha256` | `char(64)` | NO |  | '' |  |
| `scan_status` | `enum('pending','clean','infected','failed')` | NO |  | 'pending' |  |
| `uploaded_at` | `datetime(3)` | NO |  | current_timestamp(3) |  |
| `expires_at` | `datetime` | YES |  | NULL |  |

**Indexes:** `ix_rx_docs_case` (rx_case_id), `PRIMARY` (id) [UNIQUE]

**Foreign keys:** `rx_case_id` → `rx_cases.id`

### `schema_migrations` (4 rows)

| Column | Type | Null | Key | Default | Extra |
|---|---|---|---|---|---|
| `version` | `varchar(80)` | NO | PRI | NULL |  |
| `applied_at` | `datetime(3)` | NO |  | current_timestamp(3) |  |

**Indexes:** `PRIMARY` (version) [UNIQUE]

### `settings` (6 rows)

| Column | Type | Null | Key | Default | Extra |
|---|---|---|---|---|---|
| `key` | `varchar(80)` | NO | PRI | NULL |  |
| `value` | `longtext` | NO |  | NULL |  |
| `updated_by` | `varchar(60)` | NO |  | '' |  |
| `updated_at` | `datetime(3)` | NO |  | current_timestamp(3) | on update current_timestamp(3) |

**Indexes:** `PRIMARY` (key) [UNIQUE]

### `shipments` (0 rows)

| Column | Type | Null | Key | Default | Extra |
|---|---|---|---|---|---|
| `id` | `bigint(20) unsigned` | NO | PRI | NULL | auto_increment |
| `order_id` | `int(10) unsigned` | NO | MUL | NULL |  |
| `carrier` | `varchar(80)` | NO |  | '' |  |
| `tracking_number` | `varchar(120)` | YES |  | NULL |  |
| `supplier_ref` | `varchar(120)` | NO |  | '' |  |
| `status` | `enum('pending','shipped','delivered','returned')` | NO |  | 'pending' |  |
| `shipped_at` | `datetime` | YES |  | NULL |  |
| `delivered_at` | `datetime` | YES |  | NULL |  |
| `created_by` | `varchar(60)` | NO |  | '' |  |
| `created_at` | `datetime(3)` | NO |  | current_timestamp(3) |  |
| `updated_at` | `datetime(3)` | NO |  | current_timestamp(3) | on update current_timestamp(3) |

**Indexes:** `ix_shipments_order` (order_id), `PRIMARY` (id) [UNIQUE]

**Foreign keys:** `order_id` → `orders.id`

### `spec_definitions` (11 rows)

| Column | Type | Null | Key | Default | Extra |
|---|---|---|---|---|---|
| `id` | `int(10) unsigned` | NO | PRI | NULL | auto_increment |
| `code` | `varchar(80)` | NO | UNI | NULL |  |
| `data_type` | `enum('text','number','boolean','enum')` | NO |  | 'text' |  |
| `label` | `varchar(160)` | NO |  | NULL |  |
| `unit` | `varchar(40)` | NO |  | '' |  |
| `group_name` | `varchar(80)` | NO |  | 'General' |  |
| `display_order` | `int(11)` | NO |  | 0 |  |
| `regular_view` | `tinyint(1)` | NO |  | 1 |  |
| `comparison_direction` | `enum('lower_better','higher_better','none')` | NO |  | 'none' |  |
| `categories` | `varchar(255)` | NO |  | '' |  |
| `source_document` | `varchar(255)` | NO |  | '' |  |
| `verified_at` | `datetime` | YES |  | NULL |  |
| `created_at` | `datetime(3)` | NO |  | current_timestamp(3) |  |
| `updated_at` | `datetime(3)` | NO |  | current_timestamp(3) | on update current_timestamp(3) |

**Indexes:** `PRIMARY` (id) [UNIQUE], `uk_spec_code` (code) [UNIQUE]

### `spec_values` (110 rows)

| Column | Type | Null | Key | Default | Extra |
|---|---|---|---|---|---|
| `id` | `int(10) unsigned` | NO | PRI | NULL | auto_increment |
| `product_slug` | `varchar(120)` | NO | MUL | NULL |  |
| `spec_code` | `varchar(80)` | NO | MUL | NULL |  |
| `value_text` | `varchar(500)` | YES |  | NULL |  |
| `value_number` | `decimal(12,4)` | YES |  | NULL |  |
| `value_bool` | `tinyint(1)` | YES |  | NULL |  |
| `conditions` | `varchar(255)` | NO |  | '' |  |
| `reviewer` | `varchar(80)` | NO |  | '' |  |
| `verified_at` | `datetime` | YES |  | NULL |  |
| `updated_at` | `datetime(3)` | NO |  | current_timestamp(3) | on update current_timestamp(3) |

**Indexes:** `fk_specval_def` (spec_code), `PRIMARY` (id) [UNIQUE], `uk_spec_value` (product_slug,spec_code) [UNIQUE]

**Foreign keys:** `spec_code` → `spec_definitions.code`, `product_slug` → `products.slug`

### `users` (0 rows)

| Column | Type | Null | Key | Default | Extra |
|---|---|---|---|---|---|
| `id` | `int(10) unsigned` | NO | PRI | NULL | auto_increment |
| `name` | `varchar(160)` | NO |  | NULL |  |
| `email` | `varchar(255)` | NO | UNI | NULL |  |
| `phone` | `varchar(40)` | NO |  | '' |  |
| `role` | `varchar(30)` | NO |  | 'customer' |  |
| `status` | `varchar(20)` | NO | MUL | 'active' |  |
| `password_hash` | `varchar(255)` | YES |  | NULL |  |
| `email_verified_at` | `datetime` | YES |  | NULL |  |
| `created_at` | `datetime(3)` | NO |  | current_timestamp(3) |  |
| `updated_at` | `datetime(3)` | NO |  | current_timestamp(3) | on update current_timestamp(3) |
| `last_login_at` | `datetime` | YES |  | NULL |  |
| `failed_login_count` | `int(10) unsigned` | NO |  | 0 |  |
| `locked_until` | `datetime` | YES |  | NULL |  |

**Indexes:** `ix_users_status` (status), `PRIMARY` (id) [UNIQUE], `uk_users_email` (email) [UNIQUE]
