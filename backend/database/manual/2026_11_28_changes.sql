-- KwalityCare - database changes (2026-11-28)
-- Run once on the live database (phpMyAdmin > SQL). Safe to re-run: every statement checks before writing.
-- Take a backup first.
-- Same as `php artisan migrate` for the migrations listed below; use ONE of the two, not both.
-- Run the older files first if they were never applied: 2026_11_03_changes.sql, then 2026_11_14_changes.sql.

-- ---------------------------------------------------------------------------
-- 1) Razorpay payment intents (online payment is confirmed before the booking is created)
--    migration: 2026_10_25_000001_create_payment_intents_table
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS payment_intents (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  gateway VARCHAR(30) NOT NULL DEFAULT 'razorpay',
  gateway_order_id VARCHAR(100) NOT NULL,
  gateway_payment_id VARCHAR(100) NULL DEFAULT NULL,
  amount DECIMAL(10,2) NOT NULL,
  status VARCHAR(30) NOT NULL DEFAULT 'Created',
  booking_id BIGINT UNSIGNED NULL DEFAULT NULL,
  customer_id BIGINT UNSIGNED NULL DEFAULT NULL,
  payload JSON NOT NULL,
  metadata JSON NULL DEFAULT NULL,
  created_at TIMESTAMP NULL DEFAULT NULL,
  updated_at TIMESTAMP NULL DEFAULT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY payment_intents_gateway_order_id_unique (gateway_order_id),
  KEY payment_intents_gateway_payment_id_index (gateway_payment_id),
  KEY payment_intents_customer_id_index (customer_id),
  KEY payment_intents_booking_id_foreign (booking_id),
  CONSTRAINT payment_intents_booking_id_foreign FOREIGN KEY (booking_id) REFERENCES bookings (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- 2) Rate list: link an item to a sub-service and a group
--    migration: 2026_11_16_100000_add_sub_service_and_group_to_rate_items_table
-- ---------------------------------------------------------------------------
SET @exists := (SELECT COUNT(*) FROM information_schema.COLUMNS
                WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'rate_items' AND COLUMN_NAME = 'sub_service_id');
SET @sql := IF(@exists = 0,
  'ALTER TABLE rate_items ADD COLUMN sub_service_id BIGINT UNSIGNED NULL AFTER service_id, ADD CONSTRAINT rate_items_sub_service_id_foreign FOREIGN KEY (sub_service_id) REFERENCES sub_services (id) ON DELETE SET NULL',
  'SELECT ''rate_items.sub_service_id already exists'' AS info');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @exists := (SELECT COUNT(*) FROM information_schema.COLUMNS
                WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'rate_items' AND COLUMN_NAME = 'category_key');
SET @sql := IF(@exists = 0,
  'ALTER TABLE rate_items ADD COLUMN category_key VARCHAR(255) NULL AFTER sub_service_id',
  'SELECT ''rate_items.category_key already exists'' AS info');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- ---------------------------------------------------------------------------
-- 3) Sub-services: section name
--    migration: 2026_11_16_110000_add_section_to_sub_services_table
-- ---------------------------------------------------------------------------
SET @exists := (SELECT COUNT(*) FROM information_schema.COLUMNS
                WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'sub_services' AND COLUMN_NAME = 'section');
SET @sql := IF(@exists = 0,
  'ALTER TABLE sub_services ADD COLUMN section VARCHAR(255) NULL AFTER description',
  'SELECT ''sub_services.section already exists'' AS info');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- ---------------------------------------------------------------------------
-- 4) Sub-services: parent sub-service (nested sub-services)
--    migration: 2026_11_16_120000_add_parent_id_to_sub_services_table
-- ---------------------------------------------------------------------------
SET @exists := (SELECT COUNT(*) FROM information_schema.COLUMNS
                WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'sub_services' AND COLUMN_NAME = 'parent_id');
SET @sql := IF(@exists = 0,
  'ALTER TABLE sub_services ADD COLUMN parent_id BIGINT UNSIGNED NULL AFTER service_id, ADD CONSTRAINT sub_services_parent_id_foreign FOREIGN KEY (parent_id) REFERENCES sub_services (id) ON DELETE SET NULL',
  'SELECT ''sub_services.parent_id already exists'' AS info');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- ---------------------------------------------------------------------------
-- 5) Rate list: labour charge column, and remove the old image column
--    migration: 2026_11_18_100000_add_labour_charge_and_drop_image_on_rate_items_table
--    NOTE: dropping `image` deletes any rate-item image paths stored there (the app no longer uses them).
-- ---------------------------------------------------------------------------
SET @exists := (SELECT COUNT(*) FROM information_schema.COLUMNS
                WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'rate_items' AND COLUMN_NAME = 'labour_charge');
SET @sql := IF(@exists = 0,
  'ALTER TABLE rate_items ADD COLUMN labour_charge DECIMAL(10,2) NULL AFTER price',
  'SELECT ''rate_items.labour_charge already exists'' AS info');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @exists := (SELECT COUNT(*) FROM information_schema.COLUMNS
                WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'rate_items' AND COLUMN_NAME = 'image');
SET @sql := IF(@exists = 1,
  'ALTER TABLE rate_items DROP COLUMN image',
  'SELECT ''rate_items.image already removed'' AS info');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- ---------------------------------------------------------------------------
-- 6) Rate list: heading (e.g. "Fan Motors")
--    migration: 2026_11_18_110000_add_heading_to_rate_items_table
-- ---------------------------------------------------------------------------
SET @exists := (SELECT COUNT(*) FROM information_schema.COLUMNS
                WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'rate_items' AND COLUMN_NAME = 'heading');
SET @sql := IF(@exists = 0,
  'ALTER TABLE rate_items ADD COLUMN heading VARCHAR(255) NULL AFTER category_key',
  'SELECT ''rate_items.heading already exists'' AS info');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- ---------------------------------------------------------------------------
-- 7) Brands: remove dead Clearbit logo URLs (the Clearbit logo API is shut down)
--    migration: 2026_11_28_100000_remove_clearbit_brand_logos
-- ---------------------------------------------------------------------------
UPDATE brands SET logo = NULL, updated_at = NOW() WHERE logo LIKE '%logo.clearbit.com%';

-- ---------------------------------------------------------------------------
-- 7b) Electrician page shows no packages on live: link the 47 electrician packages to the
--     "Electrician" sub-service (id 27), same as the local database. Only rows still unlinked are touched.
-- ---------------------------------------------------------------------------
UPDATE service_packages
SET sub_service_id = 27, updated_at = NOW()
WHERE service_id = 6
  AND sub_service_id IS NULL
  AND id IN (208,209,210,211,212,213,214,215,216,217,218,219,220,221,222,223,224,225,226,227,228,229,230,231,232,233,234,235,236,237,238,239,240,241,242,243,244,245,246,247,248,717,722,723,728,730,736)
  AND EXISTS (SELECT 1 FROM (SELECT id FROM sub_services WHERE id = 27 AND service_id = 6) s);

-- ---------------------------------------------------------------------------
-- 7c) Rate list: the 11 electrical spare parts belong to the "Electrician" sub-service (id 27),
--     so they no longer show on the plumber / carpenter rate lists. Same as the local database.
-- ---------------------------------------------------------------------------
UPDATE rate_items
SET sub_service_id = 27, updated_at = NOW()
WHERE service_id = 6
  AND sub_service_id IS NULL
  AND id IN (1,52,53,54,55,56,57,58,59,60,61)
  AND EXISTS (SELECT 1 FROM (SELECT id FROM sub_services WHERE id = 27 AND service_id = 6) s);

-- ---------------------------------------------------------------------------
-- 8) Tell Laravel these migrations are done, so a later `php artisan migrate` does not run them again.
-- ---------------------------------------------------------------------------
INSERT INTO migrations (migration, batch)
SELECT '2026_10_25_000001_create_payment_intents_table', (SELECT MAX(b.batch) + 1 FROM (SELECT batch FROM migrations) b) FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM migrations WHERE migration = '2026_10_25_000001_create_payment_intents_table');

INSERT INTO migrations (migration, batch)
SELECT '2026_11_16_100000_add_sub_service_and_group_to_rate_items_table', (SELECT MAX(b.batch) + 1 FROM (SELECT batch FROM migrations) b) FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM migrations WHERE migration = '2026_11_16_100000_add_sub_service_and_group_to_rate_items_table');

INSERT INTO migrations (migration, batch)
SELECT '2026_11_16_110000_add_section_to_sub_services_table', (SELECT MAX(b.batch) + 1 FROM (SELECT batch FROM migrations) b) FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM migrations WHERE migration = '2026_11_16_110000_add_section_to_sub_services_table');

INSERT INTO migrations (migration, batch)
SELECT '2026_11_16_120000_add_parent_id_to_sub_services_table', (SELECT MAX(b.batch) + 1 FROM (SELECT batch FROM migrations) b) FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM migrations WHERE migration = '2026_11_16_120000_add_parent_id_to_sub_services_table');

INSERT INTO migrations (migration, batch)
SELECT '2026_11_18_100000_add_labour_charge_and_drop_image_on_rate_items_table', (SELECT MAX(b.batch) + 1 FROM (SELECT batch FROM migrations) b) FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM migrations WHERE migration = '2026_11_18_100000_add_labour_charge_and_drop_image_on_rate_items_table');

INSERT INTO migrations (migration, batch)
SELECT '2026_11_18_110000_add_heading_to_rate_items_table', (SELECT MAX(b.batch) + 1 FROM (SELECT batch FROM migrations) b) FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM migrations WHERE migration = '2026_11_18_110000_add_heading_to_rate_items_table');

INSERT INTO migrations (migration, batch)
SELECT '2026_11_28_100000_remove_clearbit_brand_logos', (SELECT MAX(b.batch) + 1 FROM (SELECT batch FROM migrations) b) FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM migrations WHERE migration = '2026_11_28_100000_remove_clearbit_brand_logos');
