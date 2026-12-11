-- Migration: Add trip snapshot columns and generation metadata.
-- Apply once to databases that have not yet received these columns.

ALTER TABLE trip_monitoring
  ADD COLUMN trip_uuid CHAR(36) NULL UNIQUE AFTER trip_id,
  ADD COLUMN session ENUM('Morning','Evening') NULL AFTER route_id,
  ADD COLUMN departure_date DATE GENERATED ALWAYS AS (DATE(departure_time)) STORED,
  ADD COLUMN route_snapshot JSON NULL,
  ADD COLUMN students_snapshot JSON NULL,
  ADD COLUMN vehicle_snapshot JSON NULL,
  ADD COLUMN driver_snapshot JSON NULL,
  ADD COLUMN assistant_snapshot JSON NULL,
  ADD COLUMN version INT NOT NULL DEFAULT 1,
  ADD COLUMN generation_source ENUM('cron','api','cli') NOT NULL DEFAULT 'api';

UPDATE trip_monitoring
SET session = CASE
  WHEN TIME(departure_time) < '12:00:00' THEN 'Morning'
  ELSE 'Evening'
END
WHERE session IS NULL;

ALTER TABLE trip_monitoring
  ADD UNIQUE KEY uk_trip_route_date_session (route_id, departure_date, session);

-- Add scheduler logs table for monitoring cron runs and recovery actions
CREATE TABLE IF NOT EXISTS scheduler_logs (
  id INT AUTO_INCREMENT PRIMARY KEY,
  job_name VARCHAR(100) NOT NULL,
  run_date DATETIME NOT NULL,
  status ENUM('SUCCESS','FAILED','SKIPPED') NOT NULL DEFAULT 'SUCCESS',
  details JSON NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Ensure audit_logs exists (already present in schema.sql) — this is a safety check
-- No-op here: rely on existing audit_logs table

-- End migration
