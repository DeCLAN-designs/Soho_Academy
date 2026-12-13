-- Align existing fuel requests with the accepted/rejected decision workflow.
ALTER TABLE fuel_maintenance_requests
    MODIFY COLUMN confirmedBy VARCHAR(255) NULL,
    MODIFY COLUMN status ENUM('Pending', 'Accepted', 'Approved', 'Rejected', 'Completed')
        NOT NULL DEFAULT 'Pending';

UPDATE fuel_maintenance_requests
SET status = 'Approved'
WHERE status = 'Accepted';

UPDATE fuel_maintenance_requests
SET status = 'Approved'
WHERE status = 'Pending'
  AND confirmationStatus = 'CONFIRMED';

UPDATE fuel_maintenance_requests
SET status = 'Rejected'
WHERE status = 'Pending'
  AND confirmationStatus = 'REJECTED';

UPDATE fuel_maintenance_requests
SET confirmationStatus = CASE status
    WHEN 'Approved' THEN 'CONFIRMED'
    WHEN 'Rejected' THEN 'REJECTED'
    ELSE 'PENDING'
END
WHERE status IN ('Pending', 'Accepted', 'Rejected');

ALTER TABLE fuel_maintenance_requests
    MODIFY COLUMN status ENUM('Pending', 'Approved', 'Rejected', 'Completed')
        NOT NULL DEFAULT 'Pending';
