-- KwalityCare - database changes (2026-11-14)
-- Run once on the live database (phpMyAdmin > SQL). Safe to re-run: every statement checks before writing.
-- Take a backup first.
-- Same as `php artisan migrate` for these 3 migrations; use ONE of the two, not both.

-- ---------------------------------------------------------------------------
-- 1) Brands can be linked to a service (optional). Brands with no service stay global.
--    migration: 2026_11_14_130000_add_service_id_to_brands_table
-- ---------------------------------------------------------------------------
SET @exists := (SELECT COUNT(*) FROM information_schema.COLUMNS
                WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'brands' AND COLUMN_NAME = 'service_id');
SET @sql := IF(@exists = 0,
  'ALTER TABLE brands ADD COLUMN service_id BIGINT UNSIGNED NULL AFTER name, ADD CONSTRAINT brands_service_id_foreign FOREIGN KEY (service_id) REFERENCES services (id) ON DELETE SET NULL',
  'SELECT ''brands.service_id already exists'' AS info');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- ---------------------------------------------------------------------------
-- 2) Service packages: "Options" (ids of other packages of the same sub-service)
--    migration: 2026_11_14_140000_add_option_ids_to_service_packages_table
-- ---------------------------------------------------------------------------
SET @exists := (SELECT COUNT(*) FROM information_schema.COLUMNS
                WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'service_packages' AND COLUMN_NAME = 'option_ids');
SET @sql := IF(@exists = 0,
  'ALTER TABLE service_packages ADD COLUMN option_ids JSON NULL AFTER option_count',
  'SELECT ''service_packages.option_ids already exists'' AS info');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- ---------------------------------------------------------------------------
-- 3) Service fee ("Tax & Fees"): only on salon services and only below Rs. 1000
--    migration: 2026_11_14_120000_set_service_fee_salon_under_1000
--    (free_above = 1000 -> no fee at Rs. 1000 or more; applies_to = services whose name contains "salon")
-- ---------------------------------------------------------------------------
UPDATE settings SET `value` = '1000', updated_at = NOW() WHERE `group` = 'service_fee' AND `key` = 'free_above';
INSERT INTO settings (`group`, `key`, `value`, `type`, created_at, updated_at)
SELECT 'service_fee', 'free_above', '1000', 'number', NOW(), NOW() FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM settings WHERE `group` = 'service_fee' AND `key` = 'free_above');

UPDATE settings SET `value` = 'salon', updated_at = NOW() WHERE `group` = 'service_fee' AND `key` = 'applies_to';
INSERT INTO settings (`group`, `key`, `value`, `type`, created_at, updated_at)
SELECT 'service_fee', 'applies_to', 'salon', 'text', NOW(), NOW() FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM settings WHERE `group` = 'service_fee' AND `key` = 'applies_to');

-- ---------------------------------------------------------------------------
-- 4) Tell Laravel these 3 migrations are done, so a later `php artisan migrate` does not run them again.
-- ---------------------------------------------------------------------------
INSERT INTO migrations (migration, batch)
SELECT '2026_11_14_120000_set_service_fee_salon_under_1000', (SELECT MAX(b.batch) + 1 FROM (SELECT batch FROM migrations) b) FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM migrations WHERE migration = '2026_11_14_120000_set_service_fee_salon_under_1000');

INSERT INTO migrations (migration, batch)
SELECT '2026_11_14_130000_add_service_id_to_brands_table', (SELECT MAX(b.batch) + 1 FROM (SELECT batch FROM migrations) b) FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM migrations WHERE migration = '2026_11_14_130000_add_service_id_to_brands_table');

INSERT INTO migrations (migration, batch)
SELECT '2026_11_14_140000_add_option_ids_to_service_packages_table', (SELECT MAX(b.batch) + 1 FROM (SELECT batch FROM migrations) b) FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM migrations WHERE migration = '2026_11_14_140000_add_option_ids_to_service_packages_table');
