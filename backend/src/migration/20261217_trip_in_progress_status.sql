-- Add the active trip status used when a student is first boarded.
-- Keep the legacy value during rollout so older application instances remain compatible.
ALTER TABLE trip_monitoring
  MODIFY COLUMN status ENUM('On Time', 'In Progress', 'Delayed', 'Completed', 'Not Started', 'Overdue')
  NOT NULL DEFAULT 'Not Started';

-- Existing On Time records represent trips that have already started.
UPDATE trip_monitoring
SET status = 'In Progress'
WHERE status = 'On Time';
