const pool = require("../config/db.js");

const ROUTE_STATUSES = new Set(["Active", "Inactive", "Draft"]);

let ensureRoutesTablesPromise;
let routeColumnsPromise;
let routeAssignmentColumnsPromise;

const ensureRoutesTable = () => {
  if (!ensureRoutesTablesPromise) {
    ensureRoutesTablesPromise = pool.query(`
      CREATE TABLE IF NOT EXISTS routes (
        id INT AUTO_INCREMENT PRIMARY KEY,
        route_id VARCHAR(20) NOT NULL,
        route_name VARCHAR(200) NOT NULL,
        description TEXT NOT NULL,
        status ENUM('Active', 'Inactive', 'Draft') NOT NULL DEFAULT 'Draft',
        total_stops INT NOT NULL DEFAULT 0,
        vehicle_plate VARCHAR(20) NOT NULL,
        vehicle_model VARCHAR(100) DEFAULT NULL,
        assigned_driver VARCHAR(100) NOT NULL,
        assigned_assistant VARCHAR(100) NOT NULL,
        driver_id INT DEFAULT NULL,
        assistant_id INT DEFAULT NULL,
        created_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        created_by_user_id INT DEFAULT NULL,
        deleted_at TIMESTAMP NULL DEFAULT NULL,
        UNIQUE KEY uq_route_id (route_id),
        KEY idx_routes_status (status),
        KEY idx_routes_route_id (route_id),
        KEY idx_routes_vehicle_plate (vehicle_plate),
        KEY idx_routes_assigned_driver (assigned_driver),
        KEY idx_routes_deleted (deleted_at),
        KEY fk_routes_driver (driver_id),
        KEY fk_routes_assistant (assistant_id),
        KEY fk_routes_created_by (created_by_user_id),
        CONSTRAINT fk_routes_driver FOREIGN KEY (driver_id) REFERENCES users(id) ON DELETE SET NULL ON UPDATE CASCADE,
        CONSTRAINT fk_routes_assistant FOREIGN KEY (assistant_id) REFERENCES users(id) ON DELETE SET NULL ON UPDATE CASCADE,
        CONSTRAINT fk_routes_created_by FOREIGN KEY (created_by_user_id) REFERENCES users(id) ON DELETE SET NULL ON UPDATE CASCADE,
        CONSTRAINT fk_routes_vehicle_plate FOREIGN KEY (vehicle_plate) REFERENCES number_plates(plate_number) ON UPDATE CASCADE
      )
    `);
  }

  return ensureRoutesTablesPromise;
};

const getRouteColumns = async () => {
  await ensureRoutesTable();

  if (!routeColumnsPromise) {
    routeColumnsPromise = pool
      .query("SHOW COLUMNS FROM routes")
      .then(([rows]) => new Set(rows.map((row) => row.Field)));
  }

  return routeColumnsPromise;
};

const findRouteColumn = (columns, ...names) =>
  names.find((name) => columns.has(name));

const quoteIdentifier = (identifier) => `\`${identifier.replace(/`/g, "``")}\``;

const getRouteAssignmentColumns = async () => {
  if (!routeAssignmentColumnsPromise) {
    routeAssignmentColumnsPromise = pool
      .query("SHOW COLUMNS FROM route_assignments")
      .then(([rows]) => new Set(rows.map((row) => row.Field)));
  }

  return routeAssignmentColumnsPromise;
};

const getRouteAssignments = async (routeIds) => {
  if (!routeIds.length) return new Map();

  const columns = await getRouteAssignmentColumns();
  const routeIdColumn = findRouteColumn(columns, "routeId", "route_id");
  const plateColumn = findRouteColumn(columns, "plate_number", "numberPlate", "vehicle_plate");
  const driverColumn = findRouteColumn(columns, "driverUserId", "driver_user_id");
  const assistantColumn = findRouteColumn(columns, "assistantUserId", "assistant_user_id");
  const statusColumn = findRouteColumn(columns, "status");

  if (!routeIdColumn || !plateColumn || !driverColumn || !statusColumn) {
    const error = new Error("The route_assignments table is missing required columns.");
    error.code = "ROUTE_ASSIGNMENTS_SCHEMA_INVALID";
    throw error;
  }

  const idColumn = findRouteColumn(columns, "id");
  const orderBy = idColumn ? `ra.${quoteIdentifier(idColumn)} DESC` : `ra.${quoteIdentifier(routeIdColumn)} ASC`;
  const assistantSelect = assistantColumn
    ? `CONCAT_WS(' ', NULLIF(TRIM(a.firstName), ''), NULLIF(TRIM(a.lastName), ''))`
    : "NULL";
  const [rows] = await pool.query(
    `
      SELECT
        ra.${quoteIdentifier(routeIdColumn)} AS route_id,
        ra.${quoteIdentifier(plateColumn)} AS vehicle_plate,
        CONCAT_WS(' ', NULLIF(TRIM(d.firstName), ''), NULLIF(TRIM(d.lastName), '')) AS assigned_driver,
        ${assistantSelect} AS assigned_assistant
      FROM route_assignments ra
      LEFT JOIN users d ON d.id = ra.${quoteIdentifier(driverColumn)}
      ${assistantColumn ? `LEFT JOIN users a ON a.id = ra.${quoteIdentifier(assistantColumn)}` : ""}
      WHERE LOWER(ra.${quoteIdentifier(statusColumn)}) = 'active'
        AND ra.${quoteIdentifier(routeIdColumn)} IN (${routeIds.map(() => "?").join(", ")})
      ORDER BY ${orderBy}
    `,
    routeIds
  );

  const assignments = new Map();
  for (const row of rows) {
    if (!assignments.has(Number(row.route_id))) {
      assignments.set(Number(row.route_id), row);
    }
  }
  return assignments;
};

const resolveAssignedUserId = async (name, role) => {
  const [rows] = await pool.query(
    `
      SELECT id
      FROM users
      WHERE role = ?
        AND CONCAT_WS(' ', NULLIF(TRIM(firstName), ''), NULLIF(TRIM(lastName), '')) = ?
      LIMIT 1
    `,
    [role, name]
  );

  if (!rows.length) {
    const error = new Error(`Selected ${role.toLowerCase()} was not found.`);
    error.code = "INVALID_ROUTE_ASSIGNMENT";
    throw error;
  }
  return rows[0].id;
};

const resolveAssignmentVehiclePlate = async (plate) => {
  const normalizedPlate = String(plate || "").trim().toUpperCase().replace(/\s+/g, "");
  const [vehicles] = await pool.query(
    `
      SELECT plate_number
      FROM vehicles
      WHERE REPLACE(UPPER(TRIM(plate_number)), ' ', '') = ?
      LIMIT 1
    `,
    [normalizedPlate]
  );
  if (vehicles.length) return vehicles[0].plate_number;

  const [details] = await pool.query(
    `
      SELECT plate_number, model, type, year, capacity, fuelType, status, mileage
      FROM vehicle_details
      WHERE REPLACE(UPPER(TRIM(plate_number)), ' ', '') = ?
      LIMIT 1
    `,
    [normalizedPlate]
  );
  if (!details.length) {
    const error = new Error("Selected vehicle is not registered in the fleet.");
    error.code = "INVALID_ROUTE_ASSIGNMENT";
    throw error;
  }

  const vehicle = details[0];
  const type = String(vehicle.type || "").trim().toLowerCase();
  const vehicleType = type === "mini van" ? "Mini Bus" : type === "van" ? "Van" : "Bus";
  const fuelType = ["diesel", "petrol", "electric", "hybrid"].includes(
    String(vehicle.fuelType || "").trim().toLowerCase()
  )
    ? String(vehicle.fuelType).trim().toLowerCase()
    : "diesel";
  const status =
    String(vehicle.status || "").toLowerCase() === "maintenance"
      ? "maintenance"
      : String(vehicle.status || "").toLowerCase() === "inactive"
        ? "inactive"
        : "active";

  await pool.query(
    `
      INSERT INTO vehicles (
        plate_number,
        status,
        capacity,
        vehicleType,
        model,
        year,
        fuelType,
        currentMileage
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE plate_number = VALUES(plate_number)
    `,
    [
      vehicle.plate_number,
      status,
      Number(vehicle.capacity) || 0,
      vehicleType,
      vehicle.model || null,
      Number(vehicle.year) || null,
      fuelType,
      Number(vehicle.mileage) || 0,
    ]
  );

  return vehicle.plate_number;
};

const persistRouteAssignment = async ({ routeId, payload, currentRoute, columns }) => {
  const assignmentKeys = ["vehiclePlate", "assignedDriver", "assignedAssistant"];
  if (!assignmentKeys.some((key) => payload[key] !== undefined)) return;

  const routeHasAssignments = [
    findRouteColumn(columns, "vehicle_plate", "vehiclePlate"),
    findRouteColumn(columns, "assigned_driver", "assignedDriver"),
    findRouteColumn(columns, "assigned_assistant", "assignedAssistant"),
  ].every(Boolean);
  if (routeHasAssignments) return;

  const plate = String(payload.vehiclePlate ?? currentRoute?.vehiclePlate ?? "").trim();
  const driver = String(payload.assignedDriver ?? currentRoute?.assignedDriver ?? "").trim();
  const assistant = String(payload.assignedAssistant ?? currentRoute?.assignedAssistant ?? "").trim();
  const routeAssignmentColumns = await getRouteAssignmentColumns();
  const routeIdColumn = findRouteColumn(routeAssignmentColumns, "routeId", "route_id");
  const plateColumn = findRouteColumn(routeAssignmentColumns, "plate_number", "numberPlate", "vehicle_plate");
  const driverColumn = findRouteColumn(routeAssignmentColumns, "driverUserId", "driver_user_id");
  const assistantColumn = findRouteColumn(routeAssignmentColumns, "assistantUserId", "assistant_user_id");
  const statusColumn = findRouteColumn(routeAssignmentColumns, "status");
  const creatorColumn = findRouteColumn(routeAssignmentColumns, "createdByUserId", "created_by_user_id");
  const idColumn = findRouteColumn(routeAssignmentColumns, "id");
  const explicitlyCleared =
    payload.assignedDriver !== undefined &&
    payload.assignedAssistant !== undefined &&
    !String(payload.assignedDriver || "").trim() &&
    !String(payload.assignedAssistant || "").trim();

  if (!routeIdColumn || !plateColumn || !driverColumn || !statusColumn) {
    const error = new Error("The route_assignments table is missing required columns.");
    error.code = "ROUTE_ASSIGNMENTS_SCHEMA_INVALID";
    throw error;
  }

  if (explicitlyCleared || (!plate && !driver && !assistant)) {
    await pool.query(
      `UPDATE route_assignments SET ${quoteIdentifier(statusColumn)} = 'inactive' WHERE ${quoteIdentifier(routeIdColumn)} = ? AND LOWER(${quoteIdentifier(statusColumn)}) = 'active'`,
      [routeId]
    );
    return;
  }

  if (!plate || !driver) {
    const error = new Error("A vehicle and driver are required for a route assignment.");
    error.code = "INVALID_ROUTE_ASSIGNMENT";
    throw error;
  }

  const assignmentPlate = await resolveAssignmentVehiclePlate(plate);
  const driverUserId = await resolveAssignedUserId(driver, "Driver");
  const assistantUserId = assistant
    ? await resolveAssignedUserId(assistant, "Bus Assistant")
    : null;
  const [existingRows] = await pool.query(
    `
      SELECT ${idColumn ? quoteIdentifier(idColumn) : "1"} AS id
      FROM route_assignments
      WHERE ${quoteIdentifier(routeIdColumn)} = ?
        AND LOWER(${quoteIdentifier(statusColumn)}) = 'active'
      ORDER BY ${idColumn ? `${quoteIdentifier(idColumn)} DESC` : `${quoteIdentifier(routeIdColumn)} ASC`}
      LIMIT 1
    `,
    [routeId]
  );

  const assignmentValues = [
    [plateColumn, assignmentPlate],
    [driverColumn, driverUserId],
    [assistantColumn, assistantUserId],
  ].filter(([column]) => column);

  if (existingRows.length) {
    const assignments = assignmentValues.map(
      ([column]) => `${quoteIdentifier(column)} = ?`
    );
    await pool.query(
      `UPDATE route_assignments SET ${assignments.join(", ")} WHERE ${quoteIdentifier(idColumn)} = ?`,
      [...assignmentValues.map(([, value]) => value), existingRows[0].id]
    );
    return;
  }

  const insertValues = [
    [routeIdColumn, routeId],
    ...assignmentValues,
    [statusColumn, "active"],
    [creatorColumn, payload.createdByUserId],
  ].filter(([column, value]) => column && value !== undefined);
  const insertColumns = insertValues.map(([column]) => quoteIdentifier(column));
  await pool.query(
    `INSERT INTO route_assignments (${insertColumns.join(", ")}) VALUES (${insertValues.map(() => "?").join(", ")})`,
    insertValues.map(([, value]) => value)
  );
};

const mapRouteRow = (row) => ({
  id: row.id,
  routeId: row.route_id ?? row.routeCode,
  routeName: row.route_name ?? row.routeName,
  description: row.description,
  vehiclePlate: row.vehicle_plate ?? row.vehiclePlate ?? null,
  vehicleModel: row.vehicle_model ?? row.vehicleModel ?? null,
  assignedDriver: row.assigned_driver ?? row.assignedDriver ?? null,
  assignedAssistant: row.assigned_assistant ?? row.assignedAssistant ?? null,
  totalStops: row.total_stops ?? row.totalStops ?? 0,
  status: row.status,
  createdAt: row.created_at ?? row.createdAt,
  updatedAt: row.updated_at ?? row.updatedAt,
});

const hasFlatAssignmentColumns = (row) =>
  ["vehicle_plate", "vehiclePlate"].some((column) =>
    Object.prototype.hasOwnProperty.call(row, column)
  ) &&
  ["assigned_driver", "assignedDriver"].some((column) =>
    Object.prototype.hasOwnProperty.call(row, column)
  ) &&
  ["assigned_assistant", "assignedAssistant"].some((column) =>
    Object.prototype.hasOwnProperty.call(row, column)
  );

const normalizeRouteId = (routeId) => String(routeId || "").trim();

const listRoutes = async () => {
  await ensureRoutesTable();

  const [rows] = await pool.query(`
    SELECT *
    FROM routes
    ORDER BY id ASC
  `);

  const rowsWithoutFlatAssignments = rows.filter((row) => !hasFlatAssignmentColumns(row));
  const assignments = rowsWithoutFlatAssignments.length
    ? await getRouteAssignments(rowsWithoutFlatAssignments.map((row) => Number(row.id)))
    : new Map();
  return rows.map((row) => {
    const assignment = assignments.get(Number(row.id));
    return mapRouteRow({
      ...row,
      vehicle_plate: row.vehicle_plate ?? row.vehiclePlate ?? assignment?.vehicle_plate,
      assigned_driver: row.assigned_driver ?? row.assignedDriver ?? assignment?.assigned_driver,
      assigned_assistant: row.assigned_assistant ?? row.assignedAssistant ?? assignment?.assigned_assistant,
    });
  });
};

const createRoute = async ({ payload }) => {
  const columns = await getRouteColumns();

  const routeName = String(payload.routeName || "").trim();
  if (!routeName) {
    const error = new Error("Route name is required.");
    error.code = "ROUTE_NAME_REQUIRED";
    throw error;
  }

  let routeId = normalizeRouteId(payload.routeId || "") || null;
  const routeIdColumn = findRouteColumn(columns, "route_id", "routeCode");
  if (!routeId && routeIdColumn) {
    const quotedColumn = quoteIdentifier(routeIdColumn);
    const [rows] = await pool.query(`
      SELECT COALESCE(MAX(CAST(SUBSTRING(${quotedColumn}, 4) AS UNSIGNED)), 0) + 1 AS next_id
      FROM routes
      WHERE ${quotedColumn} REGEXP '^RT-[0-9]+$'
    `);
    routeId = `RT-${String(rows[0].next_id).padStart(3, "0")}`;
  }

  const normalizedPayload = {
    route_name: routeName,
    description: payload.description || "",
    vehicle_plate: payload.vehiclePlate || "",
    vehicle_model: payload.vehicleModel || "",
    assigned_driver: payload.assignedDriver || "",
    assigned_assistant: payload.assignedAssistant || "",
    total_stops: Number(payload.totalStops ?? 0),
    status: ROUTE_STATUSES.has(payload.status) ? payload.status : "Draft",
  };

  try {
    const routeValues = [
      [routeIdColumn, routeId],
      [findRouteColumn(columns, "route_name", "routeName"), normalizedPayload.route_name],
      [findRouteColumn(columns, "description"), normalizedPayload.description],
      [findRouteColumn(columns, "vehicle_plate", "vehiclePlate"), normalizedPayload.vehicle_plate],
      [findRouteColumn(columns, "vehicle_model", "vehicleModel"), normalizedPayload.vehicle_model],
      [findRouteColumn(columns, "assigned_driver", "assignedDriver"), normalizedPayload.assigned_driver],
      [findRouteColumn(columns, "assigned_assistant", "assignedAssistant"), normalizedPayload.assigned_assistant],
      [findRouteColumn(columns, "total_stops", "totalStops"), normalizedPayload.total_stops],
      [findRouteColumn(columns, "status"), normalizedPayload.status],
      [findRouteColumn(columns, "created_by_user_id", "createdByUserId"), payload.createdByUserId],
    ].filter(([column, value]) => column && value !== undefined);

    const insertColumns = routeValues.map(([column]) => quoteIdentifier(column));
    const insertValues = routeValues.map(([, value]) => value);
    const placeholders = insertValues.map(() => "?").join(", ");
    const [result] = await pool.query(
      `INSERT INTO routes (${insertColumns.join(", ")}) VALUES (${placeholders})`,
      insertValues
    );

    await persistRouteAssignment({
      routeId: result.insertId,
      payload,
      columns,
    });
    return getRouteById({ id: result.insertId });
  } catch (error) {
    if (error && error.code === "ER_DUP_ENTRY") {
      const duplicateError = new Error("Route ID already exists.");
      duplicateError.code = "ROUTE_ID_EXISTS";
      throw duplicateError;
    }

    throw error;
  }
};

const getRouteById = async ({ id }) => {
  await ensureRoutesTable();

  const [rows] = await pool.query(
    `
      SELECT *
      FROM routes
      WHERE id = ?
      LIMIT 1
    `,
    [id]
  );

  if (!rows.length) return null;

  const assignments = hasFlatAssignmentColumns(rows[0])
    ? new Map()
    : await getRouteAssignments([Number(id)]);
  const assignment = assignments.get(Number(id));
  return mapRouteRow({
    ...rows[0],
    vehicle_plate: rows[0].vehicle_plate ?? rows[0].vehiclePlate ?? assignment?.vehicle_plate,
    assigned_driver: rows[0].assigned_driver ?? rows[0].assignedDriver ?? assignment?.assigned_driver,
    assigned_assistant: rows[0].assigned_assistant ?? rows[0].assignedAssistant ?? assignment?.assigned_assistant,
  });
};

const updateRoute = async ({ id, payload }) => {
  const columns = await getRouteColumns();

  const currentRoute = await getRouteById({ id });
  if (!currentRoute) {
    const error = new Error("Route not found.");
    error.code = "ROUTE_NOT_FOUND";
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

  if (payload.routeName !== undefined) {
    addField(
      findRouteColumn(columns, "route_name", "routeName"),
      String(payload.routeName || "").trim()
    );
  }

  if (payload.description !== undefined) {
    addField(findRouteColumn(columns, "description"), payload.description || "");
  }

  if (payload.vehiclePlate !== undefined) {
    addField(findRouteColumn(columns, "vehicle_plate", "vehiclePlate"), payload.vehiclePlate || "");
  }

  if (payload.vehicleModel !== undefined) {
    addField(findRouteColumn(columns, "vehicle_model", "vehicleModel"), payload.vehicleModel || "");
  }

  if (payload.assignedDriver !== undefined) {
    addField(findRouteColumn(columns, "assigned_driver", "assignedDriver"), payload.assignedDriver || "");
  }

  if (payload.assignedAssistant !== undefined) {
    addField(findRouteColumn(columns, "assigned_assistant", "assignedAssistant"), payload.assignedAssistant || "");
  }

  if (payload.totalStops !== undefined) {
    addField(
      findRouteColumn(columns, "total_stops", "totalStops"),
      Number(payload.totalStops ?? 0)
    );
  }

  if (payload.status !== undefined) {
    if (!ROUTE_STATUSES.has(payload.status)) {
      const error = new Error("Invalid route status.");
      error.code = "INVALID_ROUTE_STATUS";
      throw error;
    }

    addField(findRouteColumn(columns, "status"), payload.status);
  }

  if (fields.length > 0) {
    values.push(id);
    await pool.query(
      `
        UPDATE routes
        SET ${fields.join(", ")}
        WHERE id = ?
      `,
      values
    );
  }

  await persistRouteAssignment({
    routeId: id,
    payload: { ...payload, createdByUserId: payload.createdByUserId },
    currentRoute,
    columns,
  });

  return getRouteById({ id });
};

const updateRouteStatus = async ({ id, status }) => {
  await ensureRoutesTable();

  if (!ROUTE_STATUSES.has(status)) {
    const error = new Error("Invalid route status.");
    error.code = "INVALID_ROUTE_STATUS";
    throw error;
  }

  const [result] = await pool.query(
    `
      UPDATE routes
      SET status = ?
      WHERE id = ?
    `,
    [status, id]
  );

  if (result.affectedRows === 0) {
    const error = new Error("Route not found.");
    error.code = "ROUTE_NOT_FOUND";
    throw error;
  }

  return getRouteById({ id });
};

const deleteRoute = async ({ id }) => {
  await ensureRoutesTable();

  const assignmentColumns = await getRouteAssignmentColumns();
  const routeIdColumn = findRouteColumn(assignmentColumns, "routeId", "route_id");
  if (routeIdColumn) {
    await pool.query(
      `DELETE FROM route_assignments WHERE ${quoteIdentifier(routeIdColumn)} = ?`,
      [id]
    );
  }

  const [result] = await pool.query(`DELETE FROM routes WHERE id = ?`, [id]);

  if (result.affectedRows === 0) {
    const error = new Error("Route not found.");
    error.code = "ROUTE_NOT_FOUND";
    throw error;
  }
};

module.exports = {
  createRoute,
  deleteRoute,
  getRouteById,
  listRoutes,
  updateRoute,
  updateRouteStatus,
};
