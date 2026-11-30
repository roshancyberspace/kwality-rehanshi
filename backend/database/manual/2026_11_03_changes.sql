-- KwalityCare - database changes (2026-11-03)
-- Run once on the live database (phpMyAdmin > SQL). Safe to re-run: every statement checks before writing.
-- Take a backup first.

-- ---------------------------------------------------------------------------
-- 1) Lucknow service locations: all pincodes 226001-226031
--    Existing rows (same city + area) are left untouched, new ones get 0 professionals.
-- ---------------------------------------------------------------------------
INSERT INTO service_locations (city, area, pincode, availability, professionals_count, status, created_at, updated_at)
SELECT 'Lucknow', 'Hazratganj', '226001', 'Available', 0, 'Active', NOW(), NOW() FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM service_locations WHERE city = 'Lucknow' AND area = 'Hazratganj');

INSERT INTO service_locations (city, area, pincode, availability, professionals_count, status, created_at, updated_at)
SELECT 'Lucknow', 'Cantonment', '226002', 'Available', 0, 'Active', NOW(), NOW() FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM service_locations WHERE city = 'Lucknow' AND area = 'Cantonment');

INSERT INTO service_locations (city, area, pincode, availability, professionals_count, status, created_at, updated_at)
SELECT 'Lucknow', 'Chowk', '226003', 'Available', 0, 'Active', NOW(), NOW() FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM service_locations WHERE city = 'Lucknow' AND area = 'Chowk');

INSERT INTO service_locations (city, area, pincode, availability, professionals_count, status, created_at, updated_at)
SELECT 'Lucknow', 'Aishbagh', '226004', 'Available', 0, 'Active', NOW(), NOW() FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM service_locations WHERE city = 'Lucknow' AND area = 'Aishbagh');

INSERT INTO service_locations (city, area, pincode, availability, professionals_count, status, created_at, updated_at)
SELECT 'Lucknow', 'Alambagh', '226005', 'Available', 0, 'Active', NOW(), NOW() FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM service_locations WHERE city = 'Lucknow' AND area = 'Alambagh');

INSERT INTO service_locations (city, area, pincode, availability, professionals_count, status, created_at, updated_at)
SELECT 'Lucknow', 'Mahanagar', '226006', 'Available', 0, 'Active', NOW(), NOW() FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM service_locations WHERE city = 'Lucknow' AND area = 'Mahanagar');

INSERT INTO service_locations (city, area, pincode, availability, professionals_count, status, created_at, updated_at)
SELECT 'Lucknow', 'Lucknow 226007', '226007', 'Available', 0, 'Active', NOW(), NOW() FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM service_locations WHERE city = 'Lucknow' AND area = 'Lucknow 226007');

INSERT INTO service_locations (city, area, pincode, availability, professionals_count, status, created_at, updated_at)
SELECT 'Lucknow', 'Lucknow 226008', '226008', 'Available', 0, 'Active', NOW(), NOW() FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM service_locations WHERE city = 'Lucknow' AND area = 'Lucknow 226008');

INSERT INTO service_locations (city, area, pincode, availability, professionals_count, status, created_at, updated_at)
SELECT 'Lucknow', 'Amausi', '226009', 'Available', 0, 'Active', NOW(), NOW() FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM service_locations WHERE city = 'Lucknow' AND area = 'Amausi');

INSERT INTO service_locations (city, area, pincode, availability, professionals_count, status, created_at, updated_at)
SELECT 'Lucknow', 'Gomti Nagar', '226010', 'Available', 0, 'Active', NOW(), NOW() FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM service_locations WHERE city = 'Lucknow' AND area = 'Gomti Nagar');

INSERT INTO service_locations (city, area, pincode, availability, professionals_count, status, created_at, updated_at)
SELECT 'Lucknow', 'Lucknow 226011', '226011', 'Available', 0, 'Active', NOW(), NOW() FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM service_locations WHERE city = 'Lucknow' AND area = 'Lucknow 226011');

INSERT INTO service_locations (city, area, pincode, availability, professionals_count, status, created_at, updated_at)
SELECT 'Lucknow', 'Ashiyana', '226012', 'Available', 0, 'Active', NOW(), NOW() FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM service_locations WHERE city = 'Lucknow' AND area = 'Ashiyana');

INSERT INTO service_locations (city, area, pincode, availability, professionals_count, status, created_at, updated_at)
SELECT 'Lucknow', 'Lucknow 226013', '226013', 'Available', 0, 'Active', NOW(), NOW() FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM service_locations WHERE city = 'Lucknow' AND area = 'Lucknow 226013');

INSERT INTO service_locations (city, area, pincode, availability, professionals_count, status, created_at, updated_at)
SELECT 'Lucknow', 'Lucknow 226014', '226014', 'Available', 0, 'Active', NOW(), NOW() FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM service_locations WHERE city = 'Lucknow' AND area = 'Lucknow 226014');

INSERT INTO service_locations (city, area, pincode, availability, professionals_count, status, created_at, updated_at)
SELECT 'Lucknow', 'Lucknow 226015', '226015', 'Available', 0, 'Active', NOW(), NOW() FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM service_locations WHERE city = 'Lucknow' AND area = 'Lucknow 226015');

INSERT INTO service_locations (city, area, pincode, availability, professionals_count, status, created_at, updated_at)
SELECT 'Lucknow', 'Indira Nagar', '226016', 'Available', 0, 'Active', NOW(), NOW() FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM service_locations WHERE city = 'Lucknow' AND area = 'Indira Nagar');

INSERT INTO service_locations (city, area, pincode, availability, professionals_count, status, created_at, updated_at)
SELECT 'Lucknow', 'Rajajipuram', '226017', 'Available', 0, 'Active', NOW(), NOW() FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM service_locations WHERE city = 'Lucknow' AND area = 'Rajajipuram');

INSERT INTO service_locations (city, area, pincode, availability, professionals_count, status, created_at, updated_at)
SELECT 'Lucknow', 'Aminabad', '226018', 'Available', 0, 'Active', NOW(), NOW() FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM service_locations WHERE city = 'Lucknow' AND area = 'Aminabad');

INSERT INTO service_locations (city, area, pincode, availability, professionals_count, status, created_at, updated_at)
SELECT 'Lucknow', 'Lucknow 226019', '226019', 'Available', 0, 'Active', NOW(), NOW() FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM service_locations WHERE city = 'Lucknow' AND area = 'Lucknow 226019');

INSERT INTO service_locations (city, area, pincode, availability, professionals_count, status, created_at, updated_at)
SELECT 'Lucknow', 'Daliganj', '226020', 'Available', 0, 'Active', NOW(), NOW() FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM service_locations WHERE city = 'Lucknow' AND area = 'Daliganj');

INSERT INTO service_locations (city, area, pincode, availability, professionals_count, status, created_at, updated_at)
SELECT 'Lucknow', 'Jankipuram', '226021', 'Available', 0, 'Active', NOW(), NOW() FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM service_locations WHERE city = 'Lucknow' AND area = 'Jankipuram');

INSERT INTO service_locations (city, area, pincode, availability, professionals_count, status, created_at, updated_at)
SELECT 'Lucknow', 'Vikas Nagar', '226022', 'Available', 0, 'Active', NOW(), NOW() FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM service_locations WHERE city = 'Lucknow' AND area = 'Vikas Nagar');

INSERT INTO service_locations (city, area, pincode, availability, professionals_count, status, created_at, updated_at)
SELECT 'Lucknow', 'Krishna Nagar', '226023', 'Available', 0, 'Active', NOW(), NOW() FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM service_locations WHERE city = 'Lucknow' AND area = 'Krishna Nagar');

INSERT INTO service_locations (city, area, pincode, availability, professionals_count, status, created_at, updated_at)
SELECT 'Lucknow', 'Aliganj', '226024', 'Available', 0, 'Active', NOW(), NOW() FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM service_locations WHERE city = 'Lucknow' AND area = 'Aliganj');

INSERT INTO service_locations (city, area, pincode, availability, professionals_count, status, created_at, updated_at)
SELECT 'Lucknow', 'Lucknow 226025', '226025', 'Available', 0, 'Active', NOW(), NOW() FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM service_locations WHERE city = 'Lucknow' AND area = 'Lucknow 226025');

INSERT INTO service_locations (city, area, pincode, availability, professionals_count, status, created_at, updated_at)
SELECT 'Lucknow', 'Lucknow 226026', '226026', 'Available', 0, 'Active', NOW(), NOW() FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM service_locations WHERE city = 'Lucknow' AND area = 'Lucknow 226026');

INSERT INTO service_locations (city, area, pincode, availability, professionals_count, status, created_at, updated_at)
SELECT 'Lucknow', 'Lucknow 226027', '226027', 'Available', 0, 'Active', NOW(), NOW() FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM service_locations WHERE city = 'Lucknow' AND area = 'Lucknow 226027');

INSERT INTO service_locations (city, area, pincode, availability, professionals_count, status, created_at, updated_at)
SELECT 'Lucknow', 'Chinhat', '226028', 'Available', 0, 'Active', NOW(), NOW() FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM service_locations WHERE city = 'Lucknow' AND area = 'Chinhat');

INSERT INTO service_locations (city, area, pincode, availability, professionals_count, status, created_at, updated_at)
SELECT 'Lucknow', 'Lucknow 226029', '226029', 'Available', 0, 'Active', NOW(), NOW() FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM service_locations WHERE city = 'Lucknow' AND area = 'Lucknow 226029');

INSERT INTO service_locations (city, area, pincode, availability, professionals_count, status, created_at, updated_at)
SELECT 'Lucknow', 'Lucknow 226030', '226030', 'Available', 0, 'Active', NOW(), NOW() FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM service_locations WHERE city = 'Lucknow' AND area = 'Lucknow 226030');

INSERT INTO service_locations (city, area, pincode, availability, professionals_count, status, created_at, updated_at)
SELECT 'Lucknow', 'Lucknow 226031', '226031', 'Available', 0, 'Active', NOW(), NOW() FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM service_locations WHERE city = 'Lucknow' AND area = 'Lucknow 226031');

-- ---------------------------------------------------------------------------
-- 2) Publish every vendor's membership (public verification page + QR)
--    Same result as: php artisan migrate  (2026_11_03_000001_publish_all_vendor_memberships)
--    Existing membership values (certificate no, tier, valid until, ...) are kept; only missing ones are filled
--    and "published" is set to true. (authorized_services is not written: the app falls back to the vendor's services/skill.)
-- ---------------------------------------------------------------------------
UPDATE partners
SET metadata = JSON_MERGE_PATCH(
    COALESCE(NULLIF(metadata, ''), '{}'),
    JSON_OBJECT(
        'membership',
        JSON_MERGE_PATCH(
            JSON_OBJECT(
                'certificate_no', CONCAT('RHC-CERT-', LPAD(id, 5, '0')),
                'designation', COALESCE(NULLIF(skill, ''), 'Certified Service Professional'),
                'id_card_no', CONCAT('RHC-ID-', LPAD(id, 5, '0')),
                'member_since', DATE_FORMAT(created_at, '%Y-%m-%d'),
                'public_note', 'This vendor is authorized to provide listed services under KwalityCare standards.',
                'tier', 'Certified'
            ),
            COALESCE(JSON_EXTRACT(NULLIF(metadata, ''), '$.membership'), JSON_OBJECT()),
            JSON_OBJECT(
                'published', TRUE,
                'published_at', COALESCE(JSON_UNQUOTE(JSON_EXTRACT(NULLIF(metadata, ''), '$.membership.published_at')), DATE_FORMAT(UTC_TIMESTAMP(), '%Y-%m-%dT%H:%i:%s.000000Z')),
                'updated_at', DATE_FORMAT(UTC_TIMESTAMP(), '%Y-%m-%dT%H:%i:%s.000000Z')
            )
        )
    )
);

-- ---------------------------------------------------------------------------
-- 3) Tell Laravel this migration is already applied (so a later `php artisan migrate` will not run it again).
--    Skip this statement if you run `php artisan migrate` instead of the UPDATE above.
-- ---------------------------------------------------------------------------
INSERT INTO migrations (migration, batch)
SELECT '2026_11_03_000001_publish_all_vendor_memberships', (SELECT COALESCE(MAX(batch), 0) + 1 FROM migrations m2)
FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM migrations WHERE migration = '2026_11_03_000001_publish_all_vendor_memberships');
