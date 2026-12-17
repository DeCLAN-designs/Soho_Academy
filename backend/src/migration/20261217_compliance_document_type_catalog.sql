ALTER TABLE compliance_documents
  MODIFY COLUMN relatedTo VARCHAR(80) NOT NULL DEFAULT 'Driver';

ALTER TABLE compliance_documents
  MODIFY COLUMN documentType VARCHAR(160) NOT NULL;

CREATE TABLE IF NOT EXISTS compliance_document_categories (
  id INT AUTO_INCREMENT PRIMARY KEY,
  category_key VARCHAR(80) NOT NULL UNIQUE,
  display_name VARCHAR(120) NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  display_order SMALLINT NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS compliance_document_types (
  id INT AUTO_INCREMENT PRIMARY KEY,
  category_id INT NOT NULL,
  type_key VARCHAR(120) NOT NULL,
  display_name VARCHAR(160) NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  display_order SMALLINT NOT NULL DEFAULT 0,
  UNIQUE KEY uq_compliance_document_type (category_id, type_key),
  CONSTRAINT fk_compliance_document_type_category
    FOREIGN KEY (category_id) REFERENCES compliance_document_categories(id)
    ON UPDATE CASCADE
    ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO compliance_document_categories (category_key, display_name, display_order)
VALUES ('Driver', 'Driver', 1), ('Vehicle', 'Vehicle', 2)
ON DUPLICATE KEY UPDATE
  display_name = VALUES(display_name),
  display_order = VALUES(display_order);

INSERT INTO compliance_document_types (category_id, type_key, display_name, display_order)
SELECT category.id, seed.type_key, seed.display_name, seed.display_order
FROM (
  SELECT 'Driver' AS category_key, 'Driving License' AS type_key, 'Driving License' AS display_name, 1 AS display_order
  UNION ALL SELECT 'Driver', 'PSV', 'PSV', 2
  UNION ALL SELECT 'Driver', 'Police Clearance', 'Police Clearance', 3
  UNION ALL SELECT 'Driver', 'Other', 'Other', 4
  UNION ALL SELECT 'Vehicle', 'Insurance', 'Insurance', 1
  UNION ALL SELECT 'Vehicle', 'NTSA Inspection', 'NTSA Inspection', 2
  UNION ALL SELECT 'Vehicle', 'Speed Governor', 'Speed Governor', 3
  UNION ALL SELECT 'Vehicle', 'RSL', 'RSL', 4
  UNION ALL SELECT 'Vehicle', 'Warranty Certificate', 'Warranty Certificate', 5
  UNION ALL SELECT 'Vehicle', 'Other', 'Other', 6
) AS seed
JOIN compliance_document_categories AS category
  ON category.category_key = seed.category_key
ON DUPLICATE KEY UPDATE
  display_name = VALUES(display_name),
  display_order = VALUES(display_order);
