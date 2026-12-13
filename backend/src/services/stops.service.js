const pool = require("../config/db.js");

const STOP_TYPES = new Set(["Pickup", "Dropoff", "Both"]);
const STOP_STATUSES = new Set(["Active", "Inactive"]);

let ensureStopsTablePromise;
let stopColumnsPromise;
let routeColumnsPromise;

const ensureStopsTable = () => {
  if (!ensureStopsTablePromise) {
    ensureStopsTablePromise = pool.query(`
      CREATE TABLE IF NOT EXISTS stops (
        id INT AUTO_INCREMENT PRIMARY KEY,
        stop_id VARCHAR(20) NOT NULL UNIQUE,
        stop_name VARCHAR(200) NOT NULL,
        stop_type ENUM('Pickup', 'Dropoff', 'Both') NOT NULL,
        address TEXT NOT NULL,
        landmark VARCHAR(200) NULL,
        latitude DECIMAL(10, 8) NULL,
        longitude DECIMAL(11, 8) NULL,
        sequence_order INT NOT NULL,
        students_assigned INT DEFAULT 0,
        status ENUM('Active', 'Inactive') DEFAULT 'Active',
        route_id INT NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        created_by_user_id INT NULL,
        deleted_at TIMESTAMP NULL,
        CONSTRAINT fk_stops_route FOREIGN KEY (route_id) REFERENCES routes(id)
          ON UPDATE CASCADE
          ON DELETE CASCADE
      )
    `);
  }

  return ensureStopsTablePromise;
};

const quoteIdentifier = (identifier) => `\`${identifier.replace(/`/g, "``")}\``;

const getStopColumns = async () => {
  await ensureStopsTable();
  if (!stopColumnsPromise) {
    stopColumnsPromise = pool
      .query("SHOW COLUMNS FROM stops")
      .then(([rows]) => new Map(rows.map((row) => [row.Field, row.Type])));
  }
  return stopColumnsPromise;
};

const getRouteColumns = async () => {
  if (!routeColumnsPromise) {
    routeColumnsPromise = pool
      .query("SHOW COLUMNS FROM routes")
      .then(([rows]) => new Set(rows.map((row) => row.Field)));
  }
  return routeColumnsPromise;
};

const findColumn = (columns, ...names) => names.find((name) => columns.has(name));
const findStopColumn = (columns, ...names) => names.find((name) => columns.has(name));
const enumSupportsValue = (definition, value) =>
  !/^enum\(/i.test(definition) ||
  definition.toLowerCase().includes(`'${value.toLowerCase()}'`);

const normalizeRouteId = (value) => String(value || "").trim();

const normalizeOptionalText = (value) => {
  if (value === undefined || value === null) return value;
  return String(value).trim();
};

const stopSelectExpression = (columns, names, fallback) => {
  const column = findStopColumn(columns, ...names);
  return column ? `s.${quoteIdentifier(column)}` : fallback;
};

const buildStopSelect = async (columns) => {
  const routeColumns = await getRouteColumns();
  const routeForeignKey = findStopColumn(columns, "route_id", "routeId");
  const routeCodeColumn = findColumn(routeColumns, "route_id", "routeCode");
  const routeNameColumn = findColumn(routeColumns, "route_name", "routeName");
  const deletedColumn = findStopColumn(columns, "deleted_at", "deletedAt");

  return {
    sql: `
      SELECT
        s.id,
        ${stopSelectExpression(columns, ["stop_id", "stopId"], "CONCAT('ST-', LPAD(s.id, 3, '0'))")} AS stop_id,
        ${stopSelectExpression(columns, ["stop_name", "stopName", "locationName"], "''")} AS stop_name,
        ${stopSelectExpression(columns, ["stop_type", "stopType"], "'Pickup'")} AS stop_type,
        ${stopSelectExpression(columns, ["address"], "NULL")} AS address,
        ${stopSelectExpression(columns, ["landmark"], "NULL")} AS landmark,
        ${stopSelectExpression(columns, ["latitude"], "NULL")} AS latitude,
        ${stopSelectExpression(columns, ["longitude"], "NULL")} AS longitude,
        ${stopSelectExpression(columns, ["sequence_order", "stopOrder"], "s.id")} AS sequence_order,
        ${stopSelectExpression(columns, ["students_assigned", "studentsAssigned"], "0")} AS students_assigned,
        ${stopSelectExpression(columns, ["status"], "'Active'")} AS status,
        ${stopSelectExpression(columns, ["created_at", "createdAt"], "NULL")} AS created_at,
        ${stopSelectExpression(columns, ["updated_at", "updatedAt"], "NULL")} AS updated_at,
        ${routeCodeColumn ? `r.${quoteIdentifier(routeCodeColumn)}` : "NULL"} AS route_ref,
        ${routeNameColumn ? `r.${quoteIdentifier(routeNameColumn)}` : "NULL"} AS route_name
      FROM stops s
      ${routeForeignKey ? `LEFT JOIN routes r ON r.id = s.${quoteIdentifier(routeForeignKey)}` : ""}
    `,
    routeForeignKey,
    deletedColumn,
  };
};

const mapStopRow = (row) => {
  const rawType = String(row.stop_type || "Pickup");
  const stopType = rawType.length
    ? `${rawType[0].toUpperCase()}${rawType.slice(1).toLowerCase()}`
    : "Pickup";

  return {
    id: row.id,
    stopId: row.stop_id,
    stopName: row.stop_name,
    stopType,
    routeId: row.route_ref ?? row.route_id ?? null,
    routeName: row.route_name ?? null,
    address: row.address,
    landmark: row.landmark ?? null,
    latitude: row.latitude ?? null,
    longitude: row.longitude ?? null,
    sequenceOrder: row.sequence_order,
    studentsAssigned: row.students_assigned ?? 0,
    status: row.status ?? "Active",
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
};

const getStopById = async (id) => {
  const columns = await getStopColumns();
  const { sql, deletedColumn } = await buildStopSelect(columns);
  const deletedFilter = deletedColumn
    ? ` AND s.${quoteIdentifier(deletedColumn)} IS NULL`
    : "";
  const [rows] = await pool.query(
    `${sql} WHERE s.id = ?${deletedFilter} LIMIT 1`,
    [id]
  );
  return rows.length > 0 ? mapStopRow(rows[0]) : null;
};

const getNextSequenceOrder = async (routeId) => {
  const columns = await getStopColumns();
  const routeColumn = findStopColumn(columns, "route_id", "routeId");
  const orderColumn = findStopColumn(columns, "sequence_order", "stopOrder");
  const deletedColumn = findStopColumn(columns, "deleted_at", "deletedAt");
  if (!routeColumn || !orderColumn) return 1;

  const deletedFilter = deletedColumn
    ? ` AND ${quoteIdentifier(deletedColumn)} IS NULL`
    : "";
  const [rows] = await pool.query(
    `
      SELECT COALESCE(MAX(${quoteIdentifier(orderColumn)}), 0) + 1 AS next_order
      FROM stops
      WHERE ${quoteIdentifier(routeColumn)} = ?${deletedFilter}
    `,
    [routeId]
  );
  return Number(rows[0]?.next_order || 1);
};

const resolveRouteId = async (routeIdValue) => {
  const routeCode = normalizeRouteId(routeIdValue);
  if (!routeCode) {
    const error = new Error("Route ID is required.");
    error.code = "ROUTE_ID_REQUIRED";
    throw error;
  }

  const columns = await getRouteColumns();
  const routeCodeColumns = ["routeCode", "route_id"].filter((column) => columns.has(column));
  const routeNameColumns = ["routeName", "route_name"].filter((column) => columns.has(column));
  if (!routeCodeColumns.length && !columns.has("id")) {
    const error = new Error("The routes table is missing its route code column.");
    error.code = "ROUTES_SCHEMA_INVALID";
    throw error;
  }

  for (const column of routeCodeColumns) {
    const [rows] = await pool.query(
      `SELECT id FROM routes WHERE ${quoteIdentifier(column)} = ? LIMIT 1`,
      [routeCode]
    );
    if (rows.length) return rows[0];
  }

  if (/^\d+$/.test(routeCode) && columns.has("id")) {
    const [rows] = await pool.query(
      "SELECT id FROM routes WHERE id = ? LIMIT 1",
      [Number(routeCode)]
    );
    if (rows.length) return rows[0];
  }

  for (const column of routeNameColumns) {
    const [rows] = await pool.query(
      `SELECT id FROM routes WHERE ${quoteIdentifier(column)} = ? LIMIT 2`,
      [routeCode]
    );
    if (rows.length > 1) {
      const error = new Error(`More than one route matches "${routeCode}". Select the route by its route ID.`);
      error.code = "ROUTE_IDENTIFIER_AMBIGUOUS";
      throw error;
    }
    if (rows.length) return rows[0];
  }

  const error = new Error(`Route "${routeCode}" was not found. Select an existing route and try again.`);
  error.code = "ROUTE_NOT_FOUND";
  error.routeIdentifier = routeCode;
  throw error;
};

const listStops = async () => {
  const columns = await getStopColumns();
  const { sql, deletedColumn } = await buildStopSelect(columns);
  const orderColumn = findStopColumn(columns, "sequence_order", "stopOrder");
  const deletedFilter = deletedColumn
    ? ` WHERE s.${quoteIdentifier(deletedColumn)} IS NULL`
    : "";
  const orderBy = orderColumn
    ? `s.${quoteIdentifier(orderColumn)} ASC, s.id ASC`
    : "s.id ASC";
  const [rows] = await pool.query(`${sql}${deletedFilter} ORDER BY ${orderBy}`);
  return rows.map(mapStopRow);
};

const createStop = async ({ payload }) => {
  const columns = await getStopColumns();
  const stopName = normalizeOptionalText(payload.stopName ?? payload.stop_name);
  if (!stopName) {
    const error = new Error("Stop name is required.");
    error.code = "STOP_NAME_REQUIRED";
    throw error;
  }

  const stopType = normalizeOptionalText(payload.stopType ?? payload.stop_type);
  if (!STOP_TYPES.has(stopType)) {
    const error = new Error("Stop type must be Pickup, Dropoff, or Both.");
    error.code = "INVALID_STOP_TYPE";
    throw error;
  }

  const address = normalizeOptionalText(payload.address);
  if (!address) {
    const error = new Error("Address is required.");
    error.code = "ADDRESS_REQUIRED";
    throw error;
  }

  const routeRow = await resolveRouteId(payload.routeId ?? payload.route_id);
  const sequenceOrder = Number.isInteger(Number(payload.sequenceOrder ?? payload.sequence_order))
    ? Number(payload.sequenceOrder ?? payload.sequence_order)
    : await getNextSequenceOrder(routeRow.id);
  const typeColumn = findStopColumn(columns, "stop_type", "stopType");
  const typeDefinition = typeColumn ? columns.get(typeColumn) : "";
  const isLowercaseEnum = /enum\('pickup'/.test(typeDefinition);
  if (stopType === "Both" && !enumSupportsValue(typeDefinition, stopType)) {
    const error = new Error("The current stops schema does not support Both stop types.");
    error.code = "INVALID_STOP_TYPE";
    throw error;
  }

  const stopIdColumn = findStopColumn(columns, "stop_id", "stopId");
  let stopId = payload.stopId ?? payload.stop_id;
  if (stopIdColumn && !stopId) {
    const [rows] = await pool.query(
      "SELECT COALESCE(MAX(id), 0) + 1 AS next_id FROM stops"
    );
    stopId = `ST-${String(rows[0]?.next_id || 1).padStart(3, "0")}`;
  }

  const valuesByColumn = [
    [stopIdColumn, stopId],
    [findStopColumn(columns, "stop_name", "stopName", "locationName"), stopName],
    [typeColumn, isLowercaseEnum ? stopType.toLowerCase() : stopType],
    [findStopColumn(columns, "address"), address],
    [findStopColumn(columns, "landmark"), normalizeOptionalText(payload.landmark) || null],
    [findStopColumn(columns, "latitude"), payload.latitude !== undefined && payload.latitude !== null ? Number(payload.latitude) : null],
    [findStopColumn(columns, "longitude"), payload.longitude !== undefined && payload.longitude !== null ? Number(payload.longitude) : null],
    [findStopColumn(columns, "sequence_order", "stopOrder"), sequenceOrder],
    [findStopColumn(columns, "students_assigned", "studentsAssigned"), Number(payload.studentsAssigned ?? payload.students_assigned ?? 0)],
    [findStopColumn(columns, "status"), STOP_STATUSES.has(payload.status) ? payload.status : "Active"],
    [findStopColumn(columns, "route_id", "routeId"), routeRow.id],
    [findStopColumn(columns, "created_by_user_id", "createdByUserId"), payload.createdByUserId ?? payload.created_by_user_id],
  ].filter(([column, value]) => column && value !== undefined);

  const insertColumns = valuesByColumn.map(([column]) => quoteIdentifier(column));
  const [result] = await pool.query(
    `INSERT INTO stops (${insertColumns.join(", ")}) VALUES (${valuesByColumn.map(() => "?").join(", ")})`,
    valuesByColumn.map(([, value]) => value)
  );
  return getStopById(result.insertId);
};

const updateStop = async ({ id, payload }) => {
  const columns = await getStopColumns();
  const currentStop = await getStopById(id);
  if (!currentStop) {
    const error = new Error("Stop not found.");
    error.code = "STOP_NOT_FOUND";
    throw error;
  }

  const fields = [];
  const values = [];
  const addField = (column, value) => {
    if (column) {
      fields.push(`${quoteIdentifier(column)} = ?`);
      values.push(value);
    }
  };

  if (payload.stopName !== undefined || payload.stop_name !== undefined) {
    const stopName = normalizeOptionalText(payload.stopName ?? payload.stop_name);
    if (!stopName) {
      const error = new Error("Stop name is required.");
      error.code = "STOP_NAME_REQUIRED";
      throw error;
    }
    addField(findStopColumn(columns, "stop_name", "stopName", "locationName"), stopName);
  }

  if (payload.stopType !== undefined || payload.stop_type !== undefined) {
    const stopType = normalizeOptionalText(payload.stopType ?? payload.stop_type);
    const typeColumn = findStopColumn(columns, "stop_type", "stopType");
    const isLowercaseEnum = typeColumn && /enum\('pickup'/.test(columns.get(typeColumn));
    if (
      !STOP_TYPES.has(stopType) ||
      (stopType === "Both" && !enumSupportsValue(columns.get(typeColumn) || "", stopType))
    ) {
      const error = new Error("Stop type is not supported by the current stops schema.");
      error.code = "INVALID_STOP_TYPE";
      throw error;
    }
    addField(typeColumn, isLowercaseEnum ? stopType.toLowerCase() : stopType);
  }

  if (payload.address !== undefined) {
    const address = normalizeOptionalText(payload.address);
    if (!address) {
      const error = new Error("Address is required.");
      error.code = "ADDRESS_REQUIRED";
      throw error;
    }
    addField(findStopColumn(columns, "address"), address);
  }

  if (payload.landmark !== undefined) {
    addField(findStopColumn(columns, "landmark"), normalizeOptionalText(payload.landmark) || null);
  }
  if (payload.latitude !== undefined) {
    addField(findStopColumn(columns, "latitude"), payload.latitude === null || payload.latitude === "" ? null : Number(payload.latitude));
  }
  if (payload.longitude !== undefined) {
    addField(findStopColumn(columns, "longitude"), payload.longitude === null || payload.longitude === "" ? null : Number(payload.longitude));
  }
  if (payload.sequenceOrder !== undefined || payload.sequence_order !== undefined) {
    addField(
      findStopColumn(columns, "sequence_order", "stopOrder"),
      Number(payload.sequenceOrder ?? payload.sequence_order)
    );
  }
  if (payload.studentsAssigned !== undefined || payload.students_assigned !== undefined) {
    addField(
      findStopColumn(columns, "students_assigned", "studentsAssigned"),
      Number(payload.studentsAssigned ?? payload.students_assigned ?? 0)
    );
  }
  if (payload.status !== undefined) {
    if (!STOP_STATUSES.has(payload.status)) {
      const error = new Error("Status must be Active or Inactive.");
      error.code = "INVALID_STOP_STATUS";
      throw error;
    }
    addField(findStopColumn(columns, "status"), payload.status);
  }
  if (payload.routeId !== undefined || payload.route_id !== undefined) {
    const routeRow = await resolveRouteId(payload.routeId ?? payload.route_id);
    addField(findStopColumn(columns, "route_id", "routeId"), routeRow.id);
  }

  if (!fields.length) return currentStop;
  values.push(id);
  await pool.query(`UPDATE stops SET ${fields.join(", ")} WHERE id = ?`, values);
  return getStopById(id);
};

const updateStopSequence = async ({ id, sequenceOrder }) => {
  const columns = await getStopColumns();
  const sequence = Number(sequenceOrder);
  if (!Number.isInteger(sequence) || sequence < 1) {
    const error = new Error("Sequence order must be a positive integer.");
    error.code = "INVALID_SEQUENCE_ORDER";
    throw error;
  }
  const orderColumn = findStopColumn(columns, "sequence_order", "stopOrder");
  if (!orderColumn) {
    const error = new Error("The stops table is missing its sequence column.");
    error.code = "STOPS_SCHEMA_INVALID";
    throw error;
  }
  const deletedColumn = findStopColumn(columns, "deleted_at", "deletedAt");
  const deletedFilter = deletedColumn
    ? ` AND ${quoteIdentifier(deletedColumn)} IS NULL`
    : "";
  const [result] = await pool.query(
    `UPDATE stops SET ${quoteIdentifier(orderColumn)} = ? WHERE id = ?${deletedFilter}`,
    [sequence, id]
  );
  if (result.affectedRows === 0) {
    const error = new Error("Stop not found.");
    error.code = "STOP_NOT_FOUND";
    throw error;
  }
  return getStopById(id);
};

const deleteStop = async ({ id }) => {
  const columns = await getStopColumns();
  const deletedColumn = findStopColumn(columns, "deleted_at", "deletedAt");
  const [result] = deletedColumn
    ? await pool.query(
        `UPDATE stops SET ${quoteIdentifier(deletedColumn)} = CURRENT_TIMESTAMP WHERE id = ? AND ${quoteIdentifier(deletedColumn)} IS NULL`,
        [id]
      )
    : await pool.query("DELETE FROM stops WHERE id = ?", [id]);

  if (result.affectedRows === 0) {
    const error = new Error("Stop not found.");
    error.code = "STOP_NOT_FOUND";
    throw error;
  }
};

module.exports = {
  createStop,
  deleteStop,
  getStopById,
  listStops,
  updateStop,
  updateStopSequence,
};
