const fs = require("fs");
const path = require("path");
const pool = require("../config/db.js");
const { ensureUsersTable } = require("./auth.service.js");

const REQUEST_TYPES = Object.freeze([
  "Fuel",
  "Service",
  "Repair and Maintenance",
  "Compliance",
]);

const REQUEST_CATEGORIES = Object.freeze([
  "Fuels & Oils",
  "Body Works and Body Parts",
  "Mechanical",
  "Wiring",
  "Puncture & Tires",
  "Insurance",
  "RSL",
  "Inspection / Speed Governors",
]);

const REQUEST_STATUSES = Object.freeze([
  "Pending",
  "Approved",
  "Rejected",
  "Completed",
]);

const SCHEMA_PATH = path.join(__dirname, "../migration/mainschema.sql");
const rawSchemaSql = fs.readFileSync(SCHEMA_PATH, "utf8");

let ensureFuelMaintenanceTablesPromise;

const extractCreateTableSql = (tableName) => {
  const createTableRegex = new RegExp(
    `CREATE\\s+TABLE\\s+(?:IF\\s+NOT\\s+EXISTS\\s+)?${tableName}\\s*\\([\\s\\S]*?\\)\\s*(?:COMMENT\\s*=\\s*'[^']*')?\\s*;`,
    "i"
  );
  const match = rawSchemaSql.match(createTableRegex);

  if (!match) {
    return null;
  }

  return match[0].replace(
    new RegExp(
      `^CREATE\\s+TABLE\\s+(?:IF\\s+NOT\\s+EXISTS\\s+)?${tableName}`,
      "i"
    ),
    `CREATE TABLE IF NOT EXISTS ${tableName}`
  );
};

const fuelMaintenanceTableSql =
  extractCreateTableSql("fuel_maintenance_requests") ||
  `
    CREATE TABLE IF NOT EXISTS fuel_maintenance_requests (
      id INT AUTO_INCREMENT PRIMARY KEY,
      requestDate DATE NOT NULL,
      requestTime TIME NOT NULL,
      numberPlate VARCHAR(20) NOT NULL,
      currentMileage INT NOT NULL,
      requestType ENUM('Fuel', 'Service', 'Repair and Maintenance', 'Compliance') NOT NULL,
      requestedBy VARCHAR(255) NOT NULL,
      category ENUM(
        'Fuels & Oils',
        'Body Works and Body Parts',
        'Mechanical',
        'Wiring',
        'Puncture & Tires',
        'Insurance',
        'RSL',
        'Inspection / Speed Governors'
      ) NOT NULL,
      description TEXT NOT NULL,
      amount DECIMAL(12, 2) NULL,
      confirmedBy VARCHAR(255) NULL,
      confirmedByUserId INT NULL,
      confirmationStatus ENUM('PENDING', 'CONFIRMED', 'REJECTED') NOT NULL DEFAULT 'PENDING',
      confirmedAt TIMESTAMP NULL,
      status ENUM('Pending', 'Approved', 'Rejected', 'Completed') NOT NULL DEFAULT 'Pending',
      createdByUserId INT NOT NULL,
      createdAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updatedAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      CONSTRAINT fk_fuel_maintenance_plate
        FOREIGN KEY (numberPlate) REFERENCES number_plates(plate_number)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,
      CONSTRAINT fk_fuel_maintenance_created_by
        FOREIGN KEY (createdByUserId) REFERENCES users(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT
    )
  `;

const ensureRequestTimeColumn = async () => {
  const [rows] = await pool.query(
    `
      SELECT COLUMN_NAME, IS_NULLABLE
      FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE()
        AND TABLE_NAME = 'fuel_maintenance_requests'
        AND COLUMN_NAME = 'requestTime'
      LIMIT 1
    `
  );

  if (rows.length === 0) {
    await pool.query(
      "ALTER TABLE fuel_maintenance_requests ADD COLUMN requestTime TIME NULL AFTER requestDate"
    );
    await pool.query(
      "UPDATE fuel_maintenance_requests SET requestTime = '00:00:00' WHERE requestTime IS NULL"
    );
    await pool.query(
      "ALTER TABLE fuel_maintenance_requests MODIFY COLUMN requestTime TIME NOT NULL AFTER requestDate"
    );

    return;
  }

  if (rows[0].IS_NULLABLE === "YES") {
    await pool.query(
      "UPDATE fuel_maintenance_requests SET requestTime = '00:00:00' WHERE requestTime IS NULL"
    );
    await pool.query(
      "ALTER TABLE fuel_maintenance_requests MODIFY COLUMN requestTime TIME NOT NULL AFTER requestDate"
    );
  }
};

const ensureDecisionColumns = async () => {
  const [rows] = await pool.query(
    `
      SELECT COLUMN_NAME
      FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE()
        AND TABLE_NAME = 'fuel_maintenance_requests'
    `
  );
  const existingColumns = new Set(rows.map((row) => row.COLUMN_NAME));

  if (!existingColumns.has("confirmedBy")) {
    await pool.query(
      "ALTER TABLE fuel_maintenance_requests ADD COLUMN confirmedBy VARCHAR(255) NULL AFTER amount"
    );
  }

  if (!existingColumns.has("confirmedByUserId")) {
    await pool.query(
      "ALTER TABLE fuel_maintenance_requests ADD COLUMN confirmedByUserId INT NULL AFTER confirmedBy"
    );
  }

  if (!existingColumns.has("confirmationStatus")) {
    await pool.query(
      "ALTER TABLE fuel_maintenance_requests ADD COLUMN confirmationStatus ENUM('PENDING', 'CONFIRMED', 'REJECTED') NOT NULL DEFAULT 'PENDING' AFTER confirmedByUserId"
    );
  }

  if (!existingColumns.has("confirmedAt")) {
    await pool.query(
      "ALTER TABLE fuel_maintenance_requests ADD COLUMN confirmedAt TIMESTAMP NULL AFTER confirmationStatus"
    );
  }
};

const ensureConfirmedByNullable = async () => {
  const [rows] = await pool.query(
    `
      SELECT IS_NULLABLE
      FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE()
        AND TABLE_NAME = 'fuel_maintenance_requests'
        AND COLUMN_NAME = 'confirmedBy'
      LIMIT 1
    `
  );

  if (rows.length > 0 && rows[0].IS_NULLABLE === "NO") {
    await pool.query(
      "ALTER TABLE fuel_maintenance_requests MODIFY COLUMN confirmedBy VARCHAR(255) NULL"
    );
  }
};

const ensureStatusColumn = async () => {
  const [rows] = await pool.query(
    `
      SELECT COLUMN_NAME, COLUMN_TYPE
      FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE()
        AND TABLE_NAME = 'fuel_maintenance_requests'
        AND COLUMN_NAME = 'status'
      LIMIT 1
    `
  );

  const columnType = String(rows[0]?.COLUMN_TYPE || "").toLowerCase();
  const needsFinalStatusAlter =
    rows.length === 0 ||
    columnType.includes("'accepted'") ||
    !columnType.includes("'approved'");

  if (rows.length === 0) {
    await pool.query(
      "ALTER TABLE fuel_maintenance_requests ADD COLUMN status ENUM('Pending', 'Accepted', 'Approved', 'Rejected', 'Completed') NOT NULL DEFAULT 'Pending' AFTER confirmedAt"
    );
  } else if (!columnType.includes("'approved'") || columnType.includes("'accepted'")) {
    await pool.query(
      "ALTER TABLE fuel_maintenance_requests MODIFY COLUMN status ENUM('Pending', 'Accepted', 'Approved', 'Rejected', 'Completed') NOT NULL DEFAULT 'Pending'"
    );
  }

  await pool.query(
    "UPDATE fuel_maintenance_requests SET status = 'Approved' WHERE status = 'Accepted'"
  );
  await pool.query(
    "UPDATE fuel_maintenance_requests SET status = 'Approved' WHERE status = 'Pending' AND confirmationStatus = 'CONFIRMED'"
  );
  await pool.query(
    "UPDATE fuel_maintenance_requests SET status = 'Rejected' WHERE status = 'Pending' AND confirmationStatus = 'REJECTED'"
  );
  await pool.query(
    "UPDATE fuel_maintenance_requests SET confirmationStatus = 'CONFIRMED' WHERE status = 'Approved' AND confirmationStatus = 'PENDING'"
  );
  await pool.query(
    "UPDATE fuel_maintenance_requests SET confirmationStatus = 'REJECTED' WHERE status = 'Rejected' AND confirmationStatus = 'PENDING'"
  );

  if (needsFinalStatusAlter) {
    await pool.query(
      "ALTER TABLE fuel_maintenance_requests MODIFY COLUMN status ENUM('Pending', 'Approved', 'Rejected', 'Completed') NOT NULL DEFAULT 'Pending'"
    );
  }
};

const ensureFuelMaintenanceTables = () => {
  if (!ensureFuelMaintenanceTablesPromise) {
    ensureFuelMaintenanceTablesPromise = (async () => {
      await ensureUsersTable();
      await pool.query(fuelMaintenanceTableSql);
      await ensureRequestTimeColumn();
      await ensureDecisionColumns();
      await ensureConfirmedByNullable();
      await ensureStatusColumn();
    })();
  }

  return ensureFuelMaintenanceTablesPromise;
};

const normalizeRequestStatus = (status) =>
  String(status || "").trim() === "Accepted" ? "Approved" : String(status || "").trim();

const mapFuelMaintenanceRow = (row) => {
  const status = normalizeRequestStatus(row.status);

  return {
    id: row.id,
    requestDate: row.requestDate,
    requestTime: row.requestTime,
    numberPlate: row.numberPlate,
    currentMileage: row.currentMileage,
    requestType: row.requestType,
    requestedBy: row.requestedBy,
    category: row.category,
    description: row.description,
    amount: row.amount,
    status,
    reviewedByUserId: row.confirmedByUserId ?? row.reviewedByUserId ?? null,
    reviewedByName: row.reviewedByName || null,
    decisionAt: row.confirmedAt ?? row.decisionAt ?? null,
    confirmationStatus:
      row.confirmationStatus ||
      (status === "Approved" ? "CONFIRMED" : status === "Rejected" ? "REJECTED" : "PENDING"),
    createdByUserId: row.createdByUserId,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
};

const isManagerRole = (role) =>
  ["Transport Manager", "Fuel Manager", "School Admin"].includes(String(role || ""));

const assertValidRequestPayload = (normalized) => {
  if (!REQUEST_TYPES.includes(normalized.requestType)) {
    const invalidTypeError = new Error("Invalid request type.");
    invalidTypeError.code = "INVALID_REQUEST_TYPE";
    throw invalidTypeError;
  }

  if (!/^([01]\d|2[0-3]):([0-5]\d)(:[0-5]\d)?$/.test(normalized.requestTime)) {
    const invalidRequestTimeError = new Error("Invalid request time.");
    invalidRequestTimeError.code = "INVALID_REQUEST_TIME";
    throw invalidRequestTimeError;
  }

  if (!REQUEST_CATEGORIES.includes(normalized.category)) {
    const invalidCategoryError = new Error("Invalid request category.");
    invalidCategoryError.code = "INVALID_REQUEST_CATEGORY";
    throw invalidCategoryError;
  }

  if (normalized.requestType === "Fuel") {
    if (normalized.amount === null) {
      const amountRequiredError = new Error(
        "amount is required when requestType is Fuel."
      );
      amountRequiredError.code = "AMOUNT_REQUIRED_FOR_FUEL";
      throw amountRequiredError;
    }

    if (!Number.isFinite(normalized.amount) || normalized.amount <= 0) {
      const invalidFuelAmountError = new Error("amount must be greater than zero.");
      invalidFuelAmountError.code = "INVALID_AMOUNT_FOR_FUEL";
      throw invalidFuelAmountError;
    }
  } else {
    normalized.amount = null;
  }
};

const getRequestCreator = async ({ createdByUserId }) => {
  const [creatorRows] = await pool.query(
    `
      SELECT id, firstName, lastName, role, numberPlate
      FROM users
      WHERE id = ?
      LIMIT 1
    `,
    [createdByUserId]
  );

  if (creatorRows.length === 0) {
    const missingCreatorError = new Error("Request creator was not found.");
    missingCreatorError.code = "REQUEST_CREATOR_NOT_FOUND";
    throw missingCreatorError;
  }

  return creatorRows[0];
};

const assertNumberPlateIsAvailable = async ({ numberPlate }) => {
  const [numberPlateRows] = await pool.query(
    `
      SELECT plate_number
      FROM number_plates
      WHERE plate_number = ?
        AND status = 'active'
      LIMIT 1
    `,
    [numberPlate]
  );

  if (numberPlateRows.length === 0) {
    const missingNumberPlateError = new Error("Selected number plate is not available.");
    missingNumberPlateError.code = "NUMBER_PLATE_NOT_FOUND";
    throw missingNumberPlateError;
  }
};

const assertDriverCanUseNumberPlate = ({ creator, numberPlate }) => {
  const creatorNumberPlate = String(creator.numberPlate || "")
    .trim()
    .toUpperCase();

  if (["Driver", "Bus Assistant"].includes(creator.role)) {
    if (!creatorNumberPlate) {
      const plateNotAssignedError = new Error(
        "No number plate is assigned to this staff account."
      );
      plateNotAssignedError.code = "DRIVER_NUMBER_PLATE_NOT_ASSIGNED";
      throw plateNotAssignedError;
    }

    if (numberPlate !== creatorNumberPlate) {
      const mismatchError = new Error(
        "Staff can only submit requests for their assigned number plate."
      );
      mismatchError.code = "DRIVER_NUMBER_PLATE_MISMATCH";
      throw mismatchError;
    }
  }
};

const buildRequestedBy = (creator) =>
  [creator.firstName, creator.lastName]
    .map((value) => String(value || "").trim())
    .filter(Boolean)
    .join(" ")
    .trim();

const normalizeRequestPayload = (payload) => ({
  requestDate: String(payload.requestDate || "").trim(),
  requestTime: String(payload.requestTime || "").trim(),
  numberPlate: String(payload.numberPlate || "").trim().toUpperCase(),
  currentMileage: Number(payload.currentMileage),
  requestType: String(payload.requestType || "").trim(),
  category: String(payload.category || "").trim(),
  description: String(payload.description || "").trim(),
  amount:
    typeof payload.amount === "undefined" ||
    payload.amount === null ||
    String(payload.amount).trim() === ""
      ? null
      : Number(payload.amount),
});

const selectRequestById = async ({ requestId }) => {
  const [rows] = await pool.query(
    `
      SELECT
        fmr.*,
        reviewer.id AS reviewedByUserId,
        NULLIF(TRIM(CONCAT_WS(' ', reviewer.firstName, reviewer.lastName)), '') AS reviewedByName
      FROM fuel_maintenance_requests fmr
      LEFT JOIN users reviewer ON reviewer.id = fmr.confirmedByUserId
      WHERE fmr.id = ?
      LIMIT 1
    `,
    [requestId]
  );

  if (rows.length === 0) {
    const notFoundError = new Error("Fuel and maintenance request was not found.");
    notFoundError.code = "REQUEST_NOT_FOUND";
    throw notFoundError;
  }

  return rows[0];
};

const assertCanAccessRequest = ({ request, userId, role }) => {
  if (isManagerRole(role) || Number(request.createdByUserId) === Number(userId)) {
    return;
  }

  const forbiddenError = new Error("You do not have permission for this request.");
  forbiddenError.code = "REQUEST_FORBIDDEN";
  throw forbiddenError;
};

const createFuelMaintenanceRequest = async ({ payload, createdByUserId }) => {
  await ensureFuelMaintenanceTables();

  const normalized = normalizeRequestPayload(payload);
  assertValidRequestPayload(normalized);

  const creator = await getRequestCreator({ createdByUserId });
  const requestedBy = buildRequestedBy(creator);

  assertDriverCanUseNumberPlate({
    creator,
    numberPlate: normalized.numberPlate,
  });
  await assertNumberPlateIsAvailable({ numberPlate: normalized.numberPlate });

  const [insertResult] = await pool.query(
    `
      INSERT INTO fuel_maintenance_requests (
        requestDate,
        requestTime,
        numberPlate,
        currentMileage,
        requestType,
        requestedBy,
        category,
        description,
        amount,
        confirmedByUserId,
        confirmationStatus,
        confirmedAt,
        status,
        createdByUserId
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, 'PENDING', NULL, 'Pending', ?)
    `,
    [
      normalized.requestDate,
      normalized.requestTime,
      normalized.numberPlate,
      normalized.currentMileage,
      normalized.requestType,
      requestedBy,
      normalized.category,
      normalized.description,
      normalized.amount,
      createdByUserId,
    ]
  );

  const request = await selectRequestById({ requestId: insertResult.insertId });
  return mapFuelMaintenanceRow(request);
};

const listFuelMaintenanceRequestsByUser = async ({ createdByUserId }) => {
  await ensureFuelMaintenanceTables();

  const [rows] = await pool.query(
    `
      SELECT
        fmr.*,
        reviewer.id AS reviewedByUserId,
        NULLIF(TRIM(CONCAT_WS(' ', reviewer.firstName, reviewer.lastName)), '') AS reviewedByName
      FROM fuel_maintenance_requests fmr
      LEFT JOIN users reviewer ON reviewer.id = fmr.confirmedByUserId
      WHERE fmr.createdByUserId = ?
      ORDER BY fmr.requestDate DESC, fmr.requestTime DESC, fmr.id DESC
      LIMIT 200
    `,
    [createdByUserId]
  );

  return rows.map(mapFuelMaintenanceRow);
};

const listFuelMaintenanceRequests = async ({ userId, role }) => {
  await ensureFuelMaintenanceTables();

  if (!isManagerRole(role)) {
    return listFuelMaintenanceRequestsByUser({ createdByUserId: userId });
  }

  const [rows] = await pool.query(
    `
      SELECT
        fmr.*,
        reviewer.id AS reviewedByUserId,
        NULLIF(TRIM(CONCAT_WS(' ', reviewer.firstName, reviewer.lastName)), '') AS reviewedByName
      FROM fuel_maintenance_requests fmr
      LEFT JOIN users reviewer ON reviewer.id = fmr.confirmedByUserId
      ORDER BY fmr.requestDate DESC, fmr.requestTime DESC, fmr.id DESC
      LIMIT 500
    `
  );

  return rows.map(mapFuelMaintenanceRow);
};
const listAllFuelMaintenanceRequests = async ({ 
  status = null,
  numberPlate = null,
  limit = 100,
  offset = 0,
} = {}) => {
  await ensureFuelMaintenanceTables();

  let query = `
    SELECT
      fmr.*,
      reviewer.id AS reviewedByUserId,
      NULLIF(TRIM(CONCAT_WS(' ', reviewer.firstName, reviewer.lastName)), '') AS reviewedByName
    FROM fuel_maintenance_requests fmr
    LEFT JOIN users reviewer ON reviewer.id = fmr.confirmedByUserId
    WHERE 1=1
  `;

  const params = [];

  if (status) {
    query += ` AND fmr.status = ?`;
    params.push(normalizeRequestStatus(status));
  }

  if (numberPlate) {
    query += ` AND fmr.numberPlate = ?`;
    params.push(numberPlate.toUpperCase());
  }

  query += ` ORDER BY fmr.requestDate DESC, fmr.requestTime DESC, fmr.id DESC`;
  query += ` LIMIT ? OFFSET ?`;
  params.push(limit, offset);

  const [rows] = await pool.query(query, params);

  return rows.map(mapFuelMaintenanceRow);
};

const listFuelMaintenanceRequestsByStatus = async ({ status }) => {
  await ensureFuelMaintenanceTables();

  const normalizedStatus = normalizeRequestStatus(status);

  if (!REQUEST_STATUSES.includes(normalizedStatus)) {
    const invalidStatusError = new Error("Invalid request status.");
    invalidStatusError.code = "INVALID_REQUEST_STATUS";
    throw invalidStatusError;
  }

  const [rows] = await pool.query(
    `
      SELECT
        fmr.*,
        reviewer.id AS reviewedByUserId,
        NULLIF(TRIM(CONCAT_WS(' ', reviewer.firstName, reviewer.lastName)), '') AS reviewedByName
      FROM fuel_maintenance_requests fmr
      LEFT JOIN users reviewer ON reviewer.id = fmr.confirmedByUserId
      WHERE fmr.status = ?
      ORDER BY fmr.requestDate DESC, fmr.requestTime DESC, fmr.id DESC
      LIMIT 500
    `,
    [normalizedStatus]
  );

  return rows.map(mapFuelMaintenanceRow);
};

const getFuelMaintenanceRequestById = async ({ requestId, userId, role }) => {
  await ensureFuelMaintenanceTables();

  const request = await selectRequestById({ requestId });
  assertCanAccessRequest({ request, userId, role });

  return mapFuelMaintenanceRow(request);
};

const updateFuelMaintenanceRequest = async ({
  requestId,
  payload,
  userId,
  role,
}) => {
  await ensureFuelMaintenanceTables();

  const existingRequest = await selectRequestById({ requestId });
  assertCanAccessRequest({ request: existingRequest, userId, role });

  if (!isManagerRole(role) && existingRequest.status !== "Pending") {
    const lockedError = new Error("Only pending requests can be edited.");
    lockedError.code = "REQUEST_LOCKED";
    throw lockedError;
  }

  const normalized = normalizeRequestPayload(payload);
  assertValidRequestPayload(normalized);

  const creator = await getRequestCreator({
    createdByUserId: Number(existingRequest.createdByUserId),
  });
  assertDriverCanUseNumberPlate({
    creator,
    numberPlate: normalized.numberPlate,
  });
  await assertNumberPlateIsAvailable({ numberPlate: normalized.numberPlate });

  await pool.query(
    `
      UPDATE fuel_maintenance_requests
      SET
        requestDate = ?,
        requestTime = ?,
        numberPlate = ?,
        currentMileage = ?,
        requestType = ?,
        category = ?,
        description = ?,
        amount = ?
      WHERE id = ?
      LIMIT 1
    `,
    [
      normalized.requestDate,
      normalized.requestTime,
      normalized.numberPlate,
      normalized.currentMileage,
      normalized.requestType,
      normalized.category,
      normalized.description,
      normalized.amount,
      requestId,
    ]
  );

  const updatedRequest = await selectRequestById({ requestId });
  return mapFuelMaintenanceRow(updatedRequest);
};

const updateFuelMaintenanceRequestStatus = async ({
  requestId,
  status,
  userId,
  role,
}) => {
  await ensureFuelMaintenanceTables();

  if (!isManagerRole(role)) {
    const forbiddenError = new Error("Only managers can update request status.");
    forbiddenError.code = "REQUEST_FORBIDDEN";
    throw forbiddenError;
  }

  const normalizedStatus = normalizeRequestStatus(status);

  if (
    !REQUEST_STATUSES.includes(normalizedStatus) ||
    normalizedStatus === "Pending"
  ) {
    const invalidStatusError = new Error("Invalid request status.");
    invalidStatusError.code = "INVALID_REQUEST_STATUS";
    throw invalidStatusError;
  }

  const existingRequest = await selectRequestById({ requestId });
  assertCanAccessRequest({ request: existingRequest, userId, role });

  if (normalizedStatus === "Completed") {
    if (normalizeRequestStatus(existingRequest.status) !== "Approved") {
      const lockedError = new Error("Only approved requests can be completed.");
      lockedError.code = "REQUEST_LOCKED";
      throw lockedError;
    }

    await pool.query(
      `
        UPDATE fuel_maintenance_requests
        SET status = 'Completed', updatedAt = NOW()
        WHERE id = ?
        LIMIT 1
      `,
      [requestId]
    );
  } else {
    if (normalizeRequestStatus(existingRequest.status) !== "Pending") {
      const lockedError = new Error("Only pending requests can be approved or rejected.");
      lockedError.code = "REQUEST_LOCKED";
      throw lockedError;
    }

    const confirmationStatus =
      normalizedStatus === "Approved" ? "CONFIRMED" : "REJECTED";
    const [updateResult] = await pool.query(
      `
        UPDATE fuel_maintenance_requests
        SET
          status = ?,
          confirmedBy = NULL,
          confirmedByUserId = ?,
          confirmationStatus = ?,
          confirmedAt = NOW(),
          updatedAt = NOW()
        WHERE id = ?
          AND status = 'Pending'
        LIMIT 1
      `,
      [normalizedStatus, userId, confirmationStatus, requestId]
    );

    if (updateResult.affectedRows === 0) {
      const lockedError = new Error("Only pending requests can be approved or rejected.");
      lockedError.code = "REQUEST_LOCKED";
      throw lockedError;
    }
  }

  const updatedRequest = await selectRequestById({ requestId });
  return mapFuelMaintenanceRow(updatedRequest);
};

const deleteFuelMaintenanceRequest = async ({ requestId, userId, role }) => {
  await ensureFuelMaintenanceTables();

  const existingRequest = await selectRequestById({ requestId });
  assertCanAccessRequest({ request: existingRequest, userId, role });

  if (!isManagerRole(role) && existingRequest.status !== "Pending") {
    const lockedError = new Error("Only pending requests can be deleted.");
    lockedError.code = "REQUEST_LOCKED";
    throw lockedError;
  }

  await pool.query(
    `
      DELETE FROM fuel_maintenance_requests
      WHERE id = ?
    `,
    [requestId]
  );
};

const confirmFuelMaintenanceRequest = async ({
  requestId,
  confirmedByUserId,
  confirmationStatus = "CONFIRMED",
}) => {
  await ensureFuelMaintenanceTables();

  const normalizedConfirmationStatus = String(confirmationStatus || "").toUpperCase();
  if (!["CONFIRMED", "ACCEPTED", "APPROVED", "REJECTED"].includes(normalizedConfirmationStatus)) {
    const error = new Error("Invalid confirmation status.");
    error.code = "INVALID_CONFIRMATION_STATUS";
    throw error;
  }

  const [managerRows] = await pool.query(
    `
      SELECT id, role
      FROM users
      WHERE id = ?
      LIMIT 1
    `,
    [confirmedByUserId]
  );

  if (managerRows.length === 0) {
    const error = new Error("Confirming user not found.");
    error.code = "CONFIRMING_USER_NOT_FOUND";
    throw error;
  }

  const manager = managerRows[0];
  if (manager.role !== "Transport Manager" && manager.role !== "Fuel Manager") {
    const error = new Error("Only Transport Managers and Fuel Managers can confirm requests.");
    error.code = "UNAUTHORIZED_CONFIRMATION";
    throw error;
  }

  const previousRequest = await selectRequestById({ requestId });
  const decisionStatus =
    normalizedConfirmationStatus === "REJECTED" ? "Rejected" : "Approved";
  const updatedRequest = await updateFuelMaintenanceRequestStatus({
    requestId,
    status: decisionStatus,
    userId: confirmedByUserId,
    role: manager.role,
  });

  const auditLogQuery = `
    INSERT INTO audit_logs (
      actorUserId,
      domain,
      entityType,
      entityId,
      action,
      previousStateJson,
      newStateJson
    ) VALUES (?, ?, ?, ?, ?, ?, ?)
  `;

  const previousState = {
    status: normalizeRequestStatus(previousRequest.status),
    reviewedByUserId: previousRequest.confirmedByUserId,
    decisionAt: previousRequest.confirmedAt,
  };

  const newState = {
    status: updatedRequest.status,
    reviewedByUserId: updatedRequest.reviewedByUserId,
    decisionAt: updatedRequest.decisionAt,
  };

  await pool.query(auditLogQuery, [
    confirmedByUserId,
    "fuel_maintenance",
    "FuelMaintenanceRequest",
    requestId,
    `FUEL_REQUEST_${decisionStatus.toUpperCase()}`,
    JSON.stringify(previousState),
    JSON.stringify(newState),
  ]);

  return updatedRequest;
};

module.exports = {
  REQUEST_TYPES,
  REQUEST_CATEGORIES,
  REQUEST_STATUSES,
  ensureFuelMaintenanceTables,
  createFuelMaintenanceRequest,
  deleteFuelMaintenanceRequest,
  getFuelMaintenanceRequestById,
  listFuelMaintenanceRequests,
  listFuelMaintenanceRequestsByStatus,
  listFuelMaintenanceRequestsByUser,
  updateFuelMaintenanceRequest,
  updateFuelMaintenanceRequestStatus,
  listAllFuelMaintenanceRequests,
  confirmFuelMaintenanceRequest,
};
