-- KwalityCare - database changes (2026-11-29)
-- Run once on the live database (phpMyAdmin > SQL). Safe to re-run: every statement checks before writing.
-- Take a backup first.
-- Sections 1-2 are the same as `php artisan migrate` for the migration listed below; use ONE of the two, not both.
-- Section 3 is a settings change and is needed either way.
-- Run the older files first if they were never applied: 2026_11_03_changes.sql, 2026_11_14_changes.sql, 2026_11_28_changes.sql.

-- ---------------------------------------------------------------------------
-- 1) Website AI chatbot: chat sessions and their messages
--    migration: 2026_11_29_100000_create_chatbot_tables
--    Fixes: "Table 'chatbot_sessions' doesn't exist" when the chatbot is opened.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS chatbot_sessions (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  session_key VARCHAR(64) NOT NULL,
  customer_profile_id BIGINT UNSIGNED NULL DEFAULT NULL,
  customer_name VARCHAR(255) NULL DEFAULT NULL,
  customer_phone VARCHAR(50) NULL DEFAULT NULL,
  status VARCHAR(30) NOT NULL DEFAULT 'active',
  state VARCHAR(50) NOT NULL DEFAULT 'idle',
  context JSON NULL DEFAULT NULL,
  booking_id BIGINT UNSIGNED NULL DEFAULT NULL,
  booking_no VARCHAR(100) NULL DEFAULT NULL,
  bookings_count INT UNSIGNED NOT NULL DEFAULT 0,
  messages_count INT UNSIGNED NOT NULL DEFAULT 0,
  needs_attention TINYINT(1) NOT NULL DEFAULT 0,
  ip_address VARCHAR(64) NULL DEFAULT NULL,
  user_agent TEXT NULL DEFAULT NULL,
  page_url VARCHAR(500) NULL DEFAULT NULL,
  last_message_at TIMESTAMP NULL DEFAULT NULL,
  metadata JSON NULL DEFAULT NULL,
  created_at TIMESTAMP NULL DEFAULT NULL,
  updated_at TIMESTAMP NULL DEFAULT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY chatbot_sessions_session_key_unique (session_key),
  KEY chatbot_sessions_customer_profile_id_index (customer_profile_id),
  KEY chatbot_sessions_customer_phone_index (customer_phone),
  KEY chatbot_sessions_status_index (status),
  KEY chatbot_sessions_booking_id_index (booking_id),
  KEY chatbot_sessions_needs_attention_index (needs_attention),
  KEY chatbot_sessions_last_message_at_index (last_message_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS chatbot_messages (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  chatbot_session_id BIGINT UNSIGNED NOT NULL,
  sender VARCHAR(20) NOT NULL,
  message TEXT NOT NULL,
  payload JSON NULL DEFAULT NULL,
  admin_user_id BIGINT UNSIGNED NULL DEFAULT NULL,
  created_at TIMESTAMP NULL DEFAULT NULL,
  updated_at TIMESTAMP NULL DEFAULT NULL,
  PRIMARY KEY (id),
  KEY chatbot_messages_chatbot_session_id_id_index (chatbot_session_id, id),
  CONSTRAINT chatbot_messages_chatbot_session_id_foreign FOREIGN KEY (chatbot_session_id) REFERENCES chatbot_sessions (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- 2) Tell Laravel this migration is done, so a later `php artisan migrate` does not run it again.
-- ---------------------------------------------------------------------------
INSERT INTO migrations (migration, batch)
SELECT '2026_11_29_100000_create_chatbot_tables', (SELECT MAX(b.batch) + 1 FROM (SELECT batch FROM migrations) b) FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM migrations WHERE migration = '2026_11_29_100000_create_chatbot_tables');

-- ---------------------------------------------------------------------------
-- 3) Service Fee (Tax & Fees): charge Rs. 49 on Women's Salon & Spa orders below Rs. 500.
--    Before, "min order" 500 with "free above" 100 meant the fee never applied on any order.
--    Same as Admin > Settings > Service Fee: Minimum order = 0, Free above = 500.
-- ---------------------------------------------------------------------------
INSERT INTO settings (`group`, `key`, value, type, metadata, created_at, updated_at)
VALUES ('service_fee', 'min_order', '0', 'number', '{"label":"Charge the fee only when item total is at least (Rs.)"}', NOW(), NOW())
ON DUPLICATE KEY UPDATE value = VALUES(value), updated_at = NOW();

INSERT INTO settings (`group`, `key`, value, type, metadata, created_at, updated_at)
VALUES ('service_fee', 'free_above', '500', 'number', '{"label":"No fee when item total is this much or more (Rs., 0 = never free)"}', NOW(), NOW())
ON DUPLICATE KEY UPDATE value = VALUES(value), updated_at = NOW();
