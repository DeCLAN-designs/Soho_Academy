ALTER TABLE compliance_documents
  MODIFY COLUMN relatedTo VARCHAR(80) NOT NULL DEFAULT 'Driver';

ALTER TABLE compliance_documents
  MODIFY COLUMN documentType VARCHAR(160) NOT NULL;
