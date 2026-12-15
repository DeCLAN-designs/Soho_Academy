-- Allow three grade-based departures for each route, date, and session.
-- Run once on databases that already have the trip_monitoring table.

SET @has_trip_wave = (
  SELECT COUNT(*)
  FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'trip_monitoring'
    AND COLUMN_NAME = 'trip_wave'
);
SET @add_trip_wave_sql = IF(
  @has_trip_wave = 0,
  'ALTER TABLE trip_monitoring ADD COLUMN trip_wave TINYINT UNSIGNED NOT NULL DEFAULT 1 COMMENT ''Scheduled grade band wave within the session'' AFTER session',
  'SELECT 1'
);
PREPARE add_trip_wave_stmt FROM @add_trip_wave_sql;
EXECUTE add_trip_wave_stmt;
DEALLOCATE PREPARE add_trip_wave_stmt;

SET @old_trip_unique_key = (
  SELECT INDEX_NAME
  FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'trip_monitoring'
    AND INDEX_NAME IN ('uk_trip_route_date_session', 'uq_trip_route_date_session')
  LIMIT 1
);
SET @drop_old_trip_unique_sql = IF(
  @old_trip_unique_key IS NULL,
  'SELECT 1',
  CONCAT('ALTER TABLE trip_monitoring DROP INDEX `', @old_trip_unique_key, '`')
);
PREPARE drop_old_trip_unique_stmt FROM @drop_old_trip_unique_sql;
EXECUTE drop_old_trip_unique_stmt;
DEALLOCATE PREPARE drop_old_trip_unique_stmt;

SET @has_trip_wave_unique_key = (
  SELECT COUNT(*)
  FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'trip_monitoring'
    AND INDEX_NAME = 'uk_trip_route_date_session_wave'
);
SET @add_trip_wave_unique_sql = IF(
  @has_trip_wave_unique_key = 0,
  'ALTER TABLE trip_monitoring ADD UNIQUE KEY uk_trip_route_date_session_wave (route_id, departure_date, session, trip_wave)',
  'SELECT 1'
);
PREPARE add_trip_wave_unique_stmt FROM @add_trip_wave_unique_sql;
EXECUTE add_trip_wave_unique_stmt;
DEALLOCATE PREPARE add_trip_wave_unique_stmt;
