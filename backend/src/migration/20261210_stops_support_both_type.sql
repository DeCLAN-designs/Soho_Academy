SET @stops_stop_type_enum = (
    SELECT COLUMN_TYPE
    FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'stops'
      AND COLUMN_NAME = 'stopType'
);

SET @stops_both_type_migration_sql = IF(
    @stops_stop_type_enum IS NOT NULL
      AND LOCATE(CONCAT(CHAR(39), 'both', CHAR(39)), LOWER(@stops_stop_type_enum)) = 0,
    'ALTER TABLE `stops` MODIFY COLUMN `stopType` ENUM(''pickup'',''dropoff'',''both'') NOT NULL',
    'SELECT 1'
);

PREPARE stops_both_type_migration FROM @stops_both_type_migration_sql;
EXECUTE stops_both_type_migration;
DEALLOCATE PREPARE stops_both_type_migration;
