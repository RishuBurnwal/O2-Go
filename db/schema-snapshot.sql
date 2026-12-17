-- ============================================================================
-- O2 Go Hub — complete MariaDB schema snapshot (as-is)
-- database: u666556624_o2gohub
-- generated: 2026-12-17T22:33:48Z
-- tables: 38
-- ============================================================================
SET NAMES utf8mb4;

-- accessories  (78 rows)
CREATE TABLE `accessories` (
  `id` varchar(120) NOT NULL,
  `name` varchar(255) NOT NULL,
  `price` decimal(10,2) NOT NULL DEFAULT 0.00,
  `image` varchar(1000) NOT NULL DEFAULT '',
  `note` text NOT NULL,
  `is_published` tinyint(1) NOT NULL DEFAULT 1,
  `position` int(11) NOT NULL DEFAULT 0,
  `created_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  `updated_at` datetime(3) NOT NULL DEFAULT current_timestamp(3) ON UPDATE current_timestamp(3),
  PRIMARY KEY (`id`),
  KEY `ix_accessories_position` (`position`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- accessory_compatibility  (124 rows)
CREATE TABLE `accessory_compatibility` (
  `accessory_id` varchar(120) NOT NULL,
  `product_slug` varchar(120) NOT NULL,
  PRIMARY KEY (`accessory_id`,`product_slug`),
  KEY `ix_compat_product` (`product_slug`),
  CONSTRAINT `fk_compat_accessory` FOREIGN KEY (`accessory_id`) REFERENCES `accessories` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_compat_product` FOREIGN KEY (`product_slug`) REFERENCES `products` (`slug`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- admins  (1 rows)
CREATE TABLE `admins` (
  `username` varchar(60) NOT NULL,
  `password_hash` varchar(255) NOT NULL,
  `salt` varchar(64) NOT NULL,
  `role` enum('owner','admin','catalog','support','finance','rx_reviewer','fulfillment','analytics') NOT NULL DEFAULT 'owner',
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `created_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  `updated_at` datetime(3) NOT NULL DEFAULT current_timestamp(3) ON UPDATE current_timestamp(3),
  `last_login_at` datetime DEFAULT NULL,
  `failed_login_count` int(10) unsigned NOT NULL DEFAULT 0,
  `locked_until` datetime DEFAULT NULL,
  PRIMARY KEY (`username`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- admin_login_attempts  (0 rows)
CREATE TABLE `admin_login_attempts` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `username` varchar(60) NOT NULL,
  `ip` varchar(64) NOT NULL DEFAULT '',
  `success` tinyint(1) NOT NULL DEFAULT 0,
  `attempted_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  PRIMARY KEY (`id`),
  KEY `ix_login_attempts` (`username`,`attempted_at`),
  KEY `ix_login_attempts_ip` (`ip`,`attempted_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- admin_sessions  (0 rows)
CREATE TABLE `admin_sessions` (
  `token` varchar(128) NOT NULL,
  `username` varchar(60) NOT NULL,
  `expires_at` bigint(20) NOT NULL,
  `ip` varchar(64) NOT NULL DEFAULT '',
  `user_agent` varchar(255) NOT NULL DEFAULT '',
  `created_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  PRIMARY KEY (`token`),
  KEY `ix_sessions_user` (`username`),
  KEY `ix_sessions_expires` (`expires_at`),
  CONSTRAINT `fk_sessions_admin` FOREIGN KEY (`username`) REFERENCES `admins` (`username`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- attribution_touches  (0 rows)
CREATE TABLE `attribution_touches` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `lead_id` bigint(20) unsigned DEFAULT NULL,
  `order_reference` varchar(40) NOT NULL DEFAULT '',
  `source_category` enum('paid_google','organic','direct','referral','other_paid','unknown') NOT NULL DEFAULT 'unknown',
  `utm_source` varchar(120) NOT NULL DEFAULT '',
  `utm_medium` varchar(120) NOT NULL DEFAULT '',
  `utm_campaign` varchar(160) NOT NULL DEFAULT '',
  `utm_term` varchar(160) NOT NULL DEFAULT '',
  `utm_content` varchar(160) NOT NULL DEFAULT '',
  `referrer` varchar(500) NOT NULL DEFAULT '',
  `created_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  PRIMARY KEY (`id`),
  KEY `ix_attr_lead` (`lead_id`),
  KEY `ix_attr_order` (`order_reference`),
  KEY `ix_attr_source` (`source_category`,`created_at`),
  CONSTRAINT `fk_attr_lead` FOREIGN KEY (`lead_id`) REFERENCES `leads` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- audit_log  (0 rows)
CREATE TABLE `audit_log` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `actor` varchar(60) NOT NULL DEFAULT '',
  `action` varchar(80) NOT NULL,
  `entity` varchar(60) NOT NULL DEFAULT '',
  `entity_id` varchar(120) NOT NULL DEFAULT '',
  `before_json` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin DEFAULT NULL CHECK (json_valid(`before_json`)),
  `after_json` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin DEFAULT NULL CHECK (json_valid(`after_json`)),
  `ip` varchar(64) NOT NULL DEFAULT '',
  `created_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  PRIMARY KEY (`id`),
  KEY `ix_audit_entity` (`entity`,`entity_id`),
  KEY `ix_audit_actor` (`actor`,`created_at`),
  KEY `ix_audit_created` (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- brands  (5 rows)
CREATE TABLE `brands` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `slug` varchar(80) NOT NULL,
  `name` varchar(120) NOT NULL,
  `line` varchar(255) NOT NULL DEFAULT '',
  `about` text NOT NULL,
  `founded` varchar(10) NOT NULL DEFAULT '',
  `flagship` varchar(120) NOT NULL DEFAULT '',
  `logo` varchar(500) NOT NULL DEFAULT '',
  `position` int(11) NOT NULL DEFAULT 0,
  `is_published` tinyint(1) NOT NULL DEFAULT 1,
  `created_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  `updated_at` datetime(3) NOT NULL DEFAULT current_timestamp(3) ON UPDATE current_timestamp(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_brands_slug` (`slug`),
  KEY `ix_brands_published` (`is_published`,`position`)
) ENGINE=InnoDB AUTO_INCREMENT=6 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- carts  (0 rows)
CREATE TABLE `carts` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `token` char(64) NOT NULL,
  `email` varchar(255) NOT NULL DEFAULT '',
  `status` enum('open','converted','expired') NOT NULL DEFAULT 'open',
  `expires_at` datetime DEFAULT NULL,
  `created_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  `updated_at` datetime(3) NOT NULL DEFAULT current_timestamp(3) ON UPDATE current_timestamp(3),
  `user_id` int(10) unsigned DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_carts_token` (`token`),
  KEY `ix_carts_status` (`status`,`updated_at`),
  KEY `ix_carts_user` (`user_id`),
  KEY `ix_carts_expires` (`expires_at`),
  CONSTRAINT `fk_carts_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- cart_items  (0 rows)
CREATE TABLE `cart_items` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `cart_id` int(10) unsigned NOT NULL,
  `kind` enum('product','accessory') NOT NULL DEFAULT 'product',
  `ref` varchar(120) NOT NULL,
  `name` varchar(255) NOT NULL,
  `qty` int(11) NOT NULL DEFAULT 1,
  `unit_price_cents` int(11) NOT NULL DEFAULT 0,
  `meta` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin DEFAULT NULL CHECK (json_valid(`meta`)),
  `created_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  `updated_at` datetime(3) NOT NULL DEFAULT current_timestamp(3) ON UPDATE current_timestamp(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_cart_item` (`cart_id`,`kind`,`ref`),
  KEY `ix_cart_items_cart` (`cart_id`),
  CONSTRAINT `fk_cart_items_cart` FOREIGN KEY (`cart_id`) REFERENCES `carts` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- content_pages  (0 rows)
CREATE TABLE `content_pages` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `slug` varchar(160) NOT NULL,
  `title` varchar(255) NOT NULL,
  `body` longtext NOT NULL,
  `status` enum('draft','published') NOT NULL DEFAULT 'draft',
  `seo_title` varchar(255) NOT NULL DEFAULT '',
  `seo_description` varchar(500) NOT NULL DEFAULT '',
  `noindex` tinyint(1) NOT NULL DEFAULT 0,
  `updated_by` varchar(60) NOT NULL DEFAULT '',
  `created_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  `updated_at` datetime(3) NOT NULL DEFAULT current_timestamp(3) ON UPDATE current_timestamp(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_content_slug` (`slug`),
  KEY `ix_content_status` (`status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- coupons  (3 rows)
CREATE TABLE `coupons` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `code` varchar(40) NOT NULL,
  `kind` enum('percent','fixed') NOT NULL DEFAULT 'percent',
  `value` decimal(10,2) NOT NULL DEFAULT 0.00,
  `min_subtotal_cents` int(11) NOT NULL DEFAULT 0,
  `max_discount_cents` int(11) DEFAULT NULL,
  `starts_at` datetime DEFAULT NULL,
  `ends_at` datetime DEFAULT NULL,
  `usage_limit` int(11) DEFAULT NULL,
  `used_count` int(11) NOT NULL DEFAULT 0,
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `created_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  `updated_at` datetime(3) NOT NULL DEFAULT current_timestamp(3) ON UPDATE current_timestamp(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_coupons_code` (`code`),
  KEY `ix_coupons_active` (`is_active`,`starts_at`,`ends_at`)
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- coupon_redemptions  (0 rows)
CREATE TABLE `coupon_redemptions` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `coupon_id` int(10) unsigned NOT NULL,
  `order_id` int(10) unsigned NOT NULL,
  `user_id` int(10) unsigned DEFAULT NULL,
  `email` varchar(255) NOT NULL DEFAULT '',
  `discount_cents` int(11) NOT NULL DEFAULT 0,
  `created_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_coupon_redemption_order` (`order_id`),
  KEY `ix_coupon_redemptions_coupon` (`coupon_id`),
  KEY `ix_coupon_redemptions_user` (`coupon_id`,`user_id`),
  KEY `fk_cr_user` (`user_id`),
  CONSTRAINT `fk_cr_coupon` FOREIGN KEY (`coupon_id`) REFERENCES `coupons` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_cr_order` FOREIGN KEY (`order_id`) REFERENCES `orders` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_cr_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- customer_login_attempts  (0 rows)
CREATE TABLE `customer_login_attempts` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `email` varchar(255) NOT NULL DEFAULT '',
  `ip` varchar(64) NOT NULL DEFAULT '',
  `success` tinyint(1) NOT NULL DEFAULT 0,
  `attempted_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  PRIMARY KEY (`id`),
  KEY `ix_customer_attempts_email` (`email`,`attempted_at`),
  KEY `ix_customer_attempts_ip` (`ip`,`attempted_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- customer_sessions  (0 rows)
CREATE TABLE `customer_sessions` (
  `token` varchar(128) NOT NULL,
  `user_id` int(10) unsigned NOT NULL,
  `expires_at` bigint(20) NOT NULL,
  `ip` varchar(64) NOT NULL DEFAULT '',
  `user_agent` varchar(255) NOT NULL DEFAULT '',
  `created_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  PRIMARY KEY (`token`),
  KEY `ix_customer_sessions_user` (`user_id`),
  KEY `ix_customer_sessions_expires` (`expires_at`),
  CONSTRAINT `fk_customer_sessions_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- email_verification_tokens  (0 rows)
CREATE TABLE `email_verification_tokens` (
  `token_hash` char(64) NOT NULL,
  `user_id` int(10) unsigned NOT NULL,
  `email` varchar(255) NOT NULL,
  `expires_at` datetime NOT NULL,
  `used_at` datetime DEFAULT NULL,
  `created_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  PRIMARY KEY (`token_hash`),
  KEY `ix_evt_user` (`user_id`),
  KEY `ix_evt_email` (`email`),
  KEY `ix_evt_expiry` (`expires_at`,`used_at`),
  CONSTRAINT `fk_evt_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- faqs  (6 rows)
CREATE TABLE `faqs` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `product_slug` varchar(120) DEFAULT NULL,
  `question` varchar(500) NOT NULL,
  `answer` text NOT NULL,
  `position` int(11) NOT NULL DEFAULT 0,
  `is_published` tinyint(1) NOT NULL DEFAULT 1,
  `created_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  `updated_at` datetime(3) NOT NULL DEFAULT current_timestamp(3) ON UPDATE current_timestamp(3),
  PRIMARY KEY (`id`),
  KEY `ix_faqs_product` (`product_slug`,`position`),
  KEY `ix_faqs_published` (`is_published`,`position`),
  CONSTRAINT `fk_faqs_product` FOREIGN KEY (`product_slug`) REFERENCES `products` (`slug`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=13 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- leads  (0 rows)
CREATE TABLE `leads` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `name` varchar(160) NOT NULL,
  `email` varchar(255) NOT NULL DEFAULT '',
  `phone` varchar(40) NOT NULL DEFAULT '',
  `contact_preference` varchar(20) NOT NULL DEFAULT '',
  `topic` varchar(120) NOT NULL DEFAULT '',
  `message` text NOT NULL,
  `product_slug` varchar(120) DEFAULT NULL,
  `page_path` varchar(255) NOT NULL DEFAULT '',
  `source` varchar(40) NOT NULL DEFAULT 'unknown',
  `status` enum('new','contacted','qualified','follow_up','won','lost') NOT NULL DEFAULT 'new',
  `assignee` varchar(60) NOT NULL DEFAULT '',
  `next_follow_up_at` datetime DEFAULT NULL,
  `consent_version` varchar(40) NOT NULL DEFAULT '',
  `consent_at` datetime DEFAULT NULL,
  `linked_order_reference` varchar(40) NOT NULL DEFAULT '',
  `created_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  `updated_at` datetime(3) NOT NULL DEFAULT current_timestamp(3) ON UPDATE current_timestamp(3),
  `user_id` int(10) unsigned DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `ix_leads_status` (`status`),
  KEY `ix_leads_created` (`created_at`),
  KEY `ix_leads_source` (`source`),
  KEY `ix_leads_user` (`user_id`),
  KEY `ix_leads_order` (`linked_order_reference`),
  KEY `fk_leads_product` (`product_slug`),
  CONSTRAINT `fk_leads_product` FOREIGN KEY (`product_slug`) REFERENCES `products` (`slug`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_leads_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- manual_reconciliations  (0 rows)
CREATE TABLE `manual_reconciliations` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `order_id` int(10) unsigned NOT NULL,
  `bank_reference` varchar(120) DEFAULT NULL,
  `amount_cents` int(11) NOT NULL DEFAULT 0,
  `currency` varchar(10) NOT NULL DEFAULT 'USD',
  `verified_by` varchar(60) NOT NULL,
  `verified_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  `note` varchar(500) NOT NULL DEFAULT '',
  PRIMARY KEY (`id`),
  KEY `ix_reconcile_order` (`order_id`),
  CONSTRAINT `fk_reconcile_order` FOREIGN KEY (`order_id`) REFERENCES `orders` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- orders  (0 rows)
CREATE TABLE `orders` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `reference` varchar(40) NOT NULL,
  `status` varchar(30) NOT NULL DEFAULT 'pending',
  `payment_status` varchar(20) NOT NULL DEFAULT 'unpaid',
  `fulfillment_status` varchar(20) NOT NULL DEFAULT 'unfulfilled',
  `rx_status` varchar(24) NOT NULL DEFAULT 'pending',
  `payment_method` varchar(40) NOT NULL DEFAULT '',
  `payment_order_id` varchar(120) NOT NULL DEFAULT '',
  `payment_capture_id` varchar(120) NOT NULL DEFAULT '',
  `customer_name` varchar(200) NOT NULL DEFAULT '',
  `customer_email` varchar(255) NOT NULL DEFAULT '',
  `customer_phone` varchar(40) NOT NULL DEFAULT '',
  `shipping_address` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin DEFAULT NULL CHECK (json_valid(`shipping_address`)),
  `delivery` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin DEFAULT NULL CHECK (json_valid(`delivery`)),
  `rx` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin DEFAULT NULL CHECK (json_valid(`rx`)),
  `subtotal_cents` int(11) NOT NULL DEFAULT 0,
  `discount_cents` int(11) NOT NULL DEFAULT 0,
  `shipping_cents` int(11) NOT NULL DEFAULT 0,
  `tax_cents` int(11) NOT NULL DEFAULT 0,
  `total_cents` int(11) NOT NULL DEFAULT 0,
  `coupon_code` varchar(40) NOT NULL DEFAULT '',
  `policy_version` varchar(40) NOT NULL DEFAULT '',
  `source` varchar(40) NOT NULL DEFAULT 'website',
  `source_detail` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin DEFAULT NULL CHECK (json_valid(`source_detail`)),
  `notes` text NOT NULL,
  `created_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  `updated_at` datetime(3) NOT NULL DEFAULT current_timestamp(3) ON UPDATE current_timestamp(3),
  `user_id` int(10) unsigned DEFAULT NULL,
  `cart_id` int(10) unsigned DEFAULT NULL,
  `session_id` varchar(64) NOT NULL DEFAULT '',
  `currency` char(3) NOT NULL DEFAULT 'USD',
  `cancelled_at` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_orders_reference` (`reference`),
  KEY `ix_orders_status` (`status`),
  KEY `ix_orders_payment_status` (`payment_status`),
  KEY `ix_orders_fulfillment` (`fulfillment_status`),
  KEY `ix_orders_rx` (`rx_status`),
  KEY `ix_orders_email` (`customer_email`),
  KEY `ix_orders_created` (`created_at`),
  KEY `ix_orders_user` (`user_id`),
  KEY `ix_orders_cart` (`cart_id`),
  KEY `ix_orders_session` (`session_id`),
  KEY `ix_orders_coupon` (`coupon_code`),
  CONSTRAINT `fk_orders_cart` FOREIGN KEY (`cart_id`) REFERENCES `carts` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_orders_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- order_items  (0 rows)
CREATE TABLE `order_items` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `order_id` int(10) unsigned NOT NULL,
  `kind` varchar(20) NOT NULL DEFAULT 'product',
  `ref` varchar(120) NOT NULL DEFAULT '',
  `name` varchar(255) NOT NULL,
  `qty` int(11) NOT NULL DEFAULT 1,
  `unit_price_cents` int(11) NOT NULL DEFAULT 0,
  `line_total_cents` int(11) NOT NULL DEFAULT 0,
  `requires_rx` tinyint(1) NOT NULL DEFAULT 0,
  `meta` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin DEFAULT NULL CHECK (json_valid(`meta`)),
  PRIMARY KEY (`id`),
  KEY `ix_order_items_order` (`order_id`),
  KEY `ix_order_items_ref` (`kind`,`ref`),
  CONSTRAINT `fk_order_items_order` FOREIGN KEY (`order_id`) REFERENCES `orders` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- outbox_events  (0 rows)
CREATE TABLE `outbox_events` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `dedup_key` varchar(160) NOT NULL,
  `type` varchar(80) NOT NULL,
  `payload` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin DEFAULT NULL CHECK (json_valid(`payload`)),
  `status` enum('pending','sent','failed') NOT NULL DEFAULT 'pending',
  `attempts` int(11) NOT NULL DEFAULT 0,
  `next_attempt_at` datetime DEFAULT NULL,
  `last_error` varchar(500) NOT NULL DEFAULT '',
  `created_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  `sent_at` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_outbox_dedup` (`dedup_key`),
  KEY `ix_outbox_status` (`status`,`next_attempt_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- password_reset_tokens  (0 rows)
CREATE TABLE `password_reset_tokens` (
  `token_hash` char(64) NOT NULL,
  `user_id` int(10) unsigned NOT NULL,
  `expires_at` datetime NOT NULL,
  `used_at` datetime DEFAULT NULL,
  `created_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  PRIMARY KEY (`token_hash`),
  KEY `ix_password_resets_user` (`user_id`),
  KEY `ix_password_resets_expiry` (`expires_at`,`used_at`),
  CONSTRAINT `fk_password_resets_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- payment_events  (0 rows)
CREATE TABLE `payment_events` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `provider` varchar(30) NOT NULL,
  `provider_event_id` varchar(120) NOT NULL,
  `event_type` varchar(80) NOT NULL DEFAULT '',
  `order_reference` varchar(40) NOT NULL DEFAULT '',
  `provider_order_id` varchar(120) NOT NULL DEFAULT '',
  `provider_capture_id` varchar(120) NOT NULL DEFAULT '',
  `amount_cents` int(11) NOT NULL DEFAULT 0,
  `currency` varchar(10) NOT NULL DEFAULT 'USD',
  `processing_state` enum('received','processed','ignored','failed') NOT NULL DEFAULT 'received',
  `detail` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin DEFAULT NULL CHECK (json_valid(`detail`)),
  `received_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  `processed_at` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_provider_event` (`provider`,`provider_event_id`),
  KEY `ix_payment_events_order` (`order_reference`),
  KEY `ix_payment_events_capture` (`provider_capture_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- posts  (3 rows)
CREATE TABLE `posts` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `slug` varchar(160) NOT NULL,
  `title` varchar(255) NOT NULL,
  `category` varchar(120) NOT NULL DEFAULT '',
  `excerpt` varchar(500) NOT NULL DEFAULT '',
  `body` longtext NOT NULL,
  `image` varchar(1000) NOT NULL DEFAULT '',
  `read_minutes` int(11) NOT NULL DEFAULT 5,
  `status` enum('draft','published','archived') NOT NULL DEFAULT 'draft',
  `published_at` datetime DEFAULT NULL,
  `seo_title` varchar(255) NOT NULL DEFAULT '',
  `seo_description` varchar(500) NOT NULL DEFAULT '',
  `created_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  `updated_at` datetime(3) NOT NULL DEFAULT current_timestamp(3) ON UPDATE current_timestamp(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_posts_slug` (`slug`),
  KEY `ix_posts_status` (`status`,`published_at`)
) ENGINE=InnoDB AUTO_INCREMENT=7 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- products  (10 rows)
CREATE TABLE `products` (
  `slug` varchar(120) NOT NULL,
  `name` varchar(255) NOT NULL,
  `brand` varchar(80) NOT NULL,
  `type` varchar(20) NOT NULL DEFAULT 'Portable',
  `price` decimal(10,2) NOT NULL DEFAULT 0.00,
  `list_price` decimal(10,2) DEFAULT NULL,
  `sale_price` decimal(10,2) DEFAULT NULL,
  `price_effective_from` datetime DEFAULT NULL,
  `price_effective_to` datetime DEFAULT NULL,
  `image` varchar(1000) NOT NULL DEFAULT '',
  `gallery` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin DEFAULT NULL CHECK (json_valid(`gallery`)),
  `tagline` varchar(500) NOT NULL DEFAULT '',
  `short` text NOT NULL,
  `description` text DEFAULT NULL,
  `weight` decimal(8,2) NOT NULL DEFAULT 0.00,
  `settings` varchar(120) NOT NULL DEFAULT '',
  `max_setting` int(11) NOT NULL DEFAULT 0,
  `battery` varchar(120) NOT NULL DEFAULT '',
  `battery_hours` decimal(6,2) NOT NULL DEFAULT 0.00,
  `warranty` varchar(255) NOT NULL DEFAULT '',
  `noise` varchar(120) NOT NULL DEFAULT '',
  `faa` tinyint(1) NOT NULL DEFAULT 0,
  `sku` varchar(64) DEFAULT NULL,
  `delivery` varchar(255) NOT NULL DEFAULT '',
  `dimensions` varchar(255) NOT NULL DEFAULT '',
  `best_for` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin DEFAULT NULL CHECK (json_valid(`best_for`)),
  `included` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin DEFAULT NULL CHECK (json_valid(`included`)),
  `status` enum('draft','published','archived') NOT NULL DEFAULT 'published',
  `requires_rx` tinyint(1) NOT NULL DEFAULT 1,
  `inventory_behavior` enum('supplier_on_demand','in_stock','backorder') NOT NULL DEFAULT 'supplier_on_demand',
  `stock_status` enum('available','lead_time','backorder','unavailable') NOT NULL DEFAULT 'available',
  `purchase_limit` int(11) DEFAULT NULL,
  `supplier_ref` varchar(120) NOT NULL DEFAULT '',
  `supplier_cost` decimal(10,2) DEFAULT NULL,
  `supplier_confirmed_at` datetime DEFAULT NULL,
  `supplier_confirmation_expires_at` datetime DEFAULT NULL,
  `gtin` varchar(32) NOT NULL DEFAULT '',
  `mpn` varchar(64) NOT NULL DEFAULT '',
  `seo_title` varchar(255) NOT NULL DEFAULT '',
  `seo_description` varchar(500) NOT NULL DEFAULT '',
  `canonical_policy` varchar(40) NOT NULL DEFAULT 'self',
  `index_status` enum('index','noindex') NOT NULL DEFAULT 'index',
  `position` int(11) NOT NULL DEFAULT 0,
  `created_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  `updated_at` datetime(3) NOT NULL DEFAULT current_timestamp(3) ON UPDATE current_timestamp(3),
  PRIMARY KEY (`slug`),
  UNIQUE KEY `uk_products_sku` (`sku`),
  KEY `ix_products_brand` (`brand`),
  KEY `ix_products_status` (`status`,`position`),
  CONSTRAINT `fk_products_brand` FOREIGN KEY (`brand`) REFERENCES `brands` (`slug`) ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- product_variants  (17 rows)
CREATE TABLE `product_variants` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `product_slug` varchar(120) NOT NULL,
  `variant_code` varchar(80) NOT NULL,
  `label` varchar(160) NOT NULL,
  `price` decimal(10,2) NOT NULL DEFAULT 0.00,
  `list_price` decimal(10,2) DEFAULT NULL,
  `sku` varchar(64) DEFAULT NULL,
  `stock_status` enum('in_stock','out_of_stock','backorder') NOT NULL DEFAULT 'in_stock',
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `position` int(11) NOT NULL DEFAULT 0,
  `created_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  `updated_at` datetime(3) NOT NULL DEFAULT current_timestamp(3) ON UPDATE current_timestamp(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_variant_code` (`product_slug`,`variant_code`),
  KEY `ix_variants_product` (`product_slug`,`position`),
  KEY `ix_variants_sku` (`sku`),
  CONSTRAINT `fk_variants_product` FOREIGN KEY (`product_slug`) REFERENCES `products` (`slug`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=18 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- refunds  (0 rows)
CREATE TABLE `refunds` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `order_id` int(10) unsigned NOT NULL,
  `amount_cents` int(11) NOT NULL DEFAULT 0,
  `reason` varchar(500) NOT NULL DEFAULT '',
  `provider_refund_id` varchar(120) DEFAULT NULL,
  `status` enum('pending','approved','completed','failed') NOT NULL DEFAULT 'pending',
  `created_by` varchar(60) NOT NULL DEFAULT '',
  `created_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  `completed_at` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `ix_refunds_order` (`order_id`),
  CONSTRAINT `fk_refunds_order` FOREIGN KEY (`order_id`) REFERENCES `orders` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- reviews  (9 rows)
CREATE TABLE `reviews` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `product_slug` varchar(120) DEFAULT NULL,
  `author_name` varchar(120) NOT NULL,
  `rating` tinyint(3) unsigned NOT NULL DEFAULT 5,
  `title` varchar(200) NOT NULL DEFAULT '',
  `body` text NOT NULL,
  `status` enum('pending','published','hidden') NOT NULL DEFAULT 'pending',
  `verified_order_reference` varchar(40) NOT NULL DEFAULT '',
  `created_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  `published_at` datetime DEFAULT NULL,
  `user_id` int(10) unsigned DEFAULT NULL,
  `city` varchar(120) NOT NULL DEFAULT '',
  `is_verified` tinyint(1) NOT NULL DEFAULT 0,
  `updated_at` datetime(3) NOT NULL DEFAULT current_timestamp(3) ON UPDATE current_timestamp(3),
  PRIMARY KEY (`id`),
  KEY `ix_reviews_product` (`product_slug`,`status`),
  KEY `ix_reviews_status` (`status`),
  KEY `ix_reviews_user` (`user_id`),
  CONSTRAINT `fk_reviews_product` FOREIGN KEY (`product_slug`) REFERENCES `products` (`slug`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_reviews_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `chk_reviews_rating` CHECK (`rating` between 1 and 5)
) ENGINE=InnoDB AUTO_INCREMENT=19 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- rma_requests  (0 rows)
CREATE TABLE `rma_requests` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `order_id` int(10) unsigned NOT NULL,
  `status` enum('requested','authorized','declined','received','refunded','closed') NOT NULL DEFAULT 'requested',
  `reason` varchar(500) NOT NULL DEFAULT '',
  `decision_reason` varchar(500) NOT NULL DEFAULT '',
  `resolved_by` varchar(60) NOT NULL DEFAULT '',
  `created_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  `updated_at` datetime(3) NOT NULL DEFAULT current_timestamp(3) ON UPDATE current_timestamp(3),
  PRIMARY KEY (`id`),
  KEY `ix_rma_order` (`order_id`),
  CONSTRAINT `fk_rma_order` FOREIGN KEY (`order_id`) REFERENCES `orders` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- rx_cases  (0 rows)
CREATE TABLE `rx_cases` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `order_id` int(10) unsigned NOT NULL,
  `order_item_id` int(10) unsigned DEFAULT NULL,
  `status` enum('pending','approved','rejected','needs_clarification','expired','revoked') NOT NULL DEFAULT 'pending',
  `reviewer` varchar(60) NOT NULL DEFAULT '',
  `decision_reason` varchar(500) NOT NULL DEFAULT '',
  `submitted_at` datetime DEFAULT NULL,
  `decided_at` datetime DEFAULT NULL,
  `expires_at` datetime DEFAULT NULL,
  `created_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  `updated_at` datetime(3) NOT NULL DEFAULT current_timestamp(3) ON UPDATE current_timestamp(3),
  PRIMARY KEY (`id`),
  KEY `ix_rx_cases_order` (`order_id`),
  KEY `ix_rx_cases_status` (`status`),
  KEY `ix_rx_cases_item` (`order_item_id`),
  CONSTRAINT `fk_rx_cases_item` FOREIGN KEY (`order_item_id`) REFERENCES `order_items` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_rx_cases_order` FOREIGN KEY (`order_id`) REFERENCES `orders` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- rx_documents  (0 rows)
CREATE TABLE `rx_documents` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `rx_case_id` bigint(20) unsigned NOT NULL,
  `object_key` varchar(500) NOT NULL,
  `original_name` varchar(255) NOT NULL DEFAULT '',
  `mime_type` varchar(80) NOT NULL DEFAULT '',
  `size_bytes` bigint(20) NOT NULL DEFAULT 0,
  `checksum_sha256` char(64) NOT NULL DEFAULT '',
  `scan_status` enum('pending','clean','infected','failed') NOT NULL DEFAULT 'pending',
  `uploaded_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  `expires_at` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `ix_rx_docs_case` (`rx_case_id`),
  CONSTRAINT `fk_rx_docs_case` FOREIGN KEY (`rx_case_id`) REFERENCES `rx_cases` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- schema_migrations  (4 rows)
CREATE TABLE `schema_migrations` (
  `version` varchar(80) NOT NULL,
  `applied_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  PRIMARY KEY (`version`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- settings  (6 rows)
CREATE TABLE `settings` (
  `key` varchar(80) NOT NULL,
  `value` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL CHECK (json_valid(`value`)),
  `updated_by` varchar(60) NOT NULL DEFAULT '',
  `updated_at` datetime(3) NOT NULL DEFAULT current_timestamp(3) ON UPDATE current_timestamp(3),
  PRIMARY KEY (`key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- shipments  (0 rows)
CREATE TABLE `shipments` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `order_id` int(10) unsigned NOT NULL,
  `carrier` varchar(80) NOT NULL DEFAULT '',
  `tracking_number` varchar(120) DEFAULT NULL,
  `supplier_ref` varchar(120) NOT NULL DEFAULT '',
  `status` enum('pending','shipped','delivered','returned') NOT NULL DEFAULT 'pending',
  `shipped_at` datetime DEFAULT NULL,
  `delivered_at` datetime DEFAULT NULL,
  `created_by` varchar(60) NOT NULL DEFAULT '',
  `created_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  `updated_at` datetime(3) NOT NULL DEFAULT current_timestamp(3) ON UPDATE current_timestamp(3),
  PRIMARY KEY (`id`),
  KEY `ix_shipments_order` (`order_id`),
  CONSTRAINT `fk_shipments_order` FOREIGN KEY (`order_id`) REFERENCES `orders` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- spec_definitions  (11 rows)
CREATE TABLE `spec_definitions` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `code` varchar(80) NOT NULL,
  `data_type` enum('text','number','boolean','enum') NOT NULL DEFAULT 'text',
  `label` varchar(160) NOT NULL,
  `unit` varchar(40) NOT NULL DEFAULT '',
  `group_name` varchar(80) NOT NULL DEFAULT 'General',
  `display_order` int(11) NOT NULL DEFAULT 0,
  `regular_view` tinyint(1) NOT NULL DEFAULT 1,
  `comparison_direction` enum('lower_better','higher_better','none') NOT NULL DEFAULT 'none',
  `categories` varchar(255) NOT NULL DEFAULT '',
  `source_document` varchar(255) NOT NULL DEFAULT '',
  `verified_at` datetime DEFAULT NULL,
  `created_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  `updated_at` datetime(3) NOT NULL DEFAULT current_timestamp(3) ON UPDATE current_timestamp(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_spec_code` (`code`)
) ENGINE=InnoDB AUTO_INCREMENT=12 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- spec_values  (110 rows)
CREATE TABLE `spec_values` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `product_slug` varchar(120) NOT NULL,
  `spec_code` varchar(80) NOT NULL,
  `value_text` varchar(500) DEFAULT NULL,
  `value_number` decimal(12,4) DEFAULT NULL,
  `value_bool` tinyint(1) DEFAULT NULL,
  `conditions` varchar(255) NOT NULL DEFAULT '',
  `reviewer` varchar(80) NOT NULL DEFAULT '',
  `verified_at` datetime DEFAULT NULL,
  `updated_at` datetime(3) NOT NULL DEFAULT current_timestamp(3) ON UPDATE current_timestamp(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_spec_value` (`product_slug`,`spec_code`),
  KEY `fk_specval_def` (`spec_code`),
  CONSTRAINT `fk_specval_def` FOREIGN KEY (`spec_code`) REFERENCES `spec_definitions` (`code`) ON UPDATE CASCADE,
  CONSTRAINT `fk_specval_product` FOREIGN KEY (`product_slug`) REFERENCES `products` (`slug`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=111 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- users  (0 rows)
CREATE TABLE `users` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `name` varchar(160) NOT NULL,
  `email` varchar(255) NOT NULL,
  `phone` varchar(40) NOT NULL DEFAULT '',
  `role` varchar(30) NOT NULL DEFAULT 'customer',
  `status` varchar(20) NOT NULL DEFAULT 'active',
  `password_hash` varchar(255) DEFAULT NULL,
  `email_verified_at` datetime DEFAULT NULL,
  `created_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  `updated_at` datetime(3) NOT NULL DEFAULT current_timestamp(3) ON UPDATE current_timestamp(3),
  `last_login_at` datetime DEFAULT NULL,
  `failed_login_count` int(10) unsigned NOT NULL DEFAULT 0,
  `locked_until` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_users_email` (`email`),
  KEY `ix_users_status` (`status`)
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
