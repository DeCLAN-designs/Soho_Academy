const pool = require("../config/db.js");

const ROUTE_STATUSES = new Set(["Active", "Inactive", "Draft"]);

let ensureRoutesTablesPromise;
let routeColumnsPromise;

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

const normalizeRouteId = (routeId) => String(routeId || "").trim();

const listRoutes = async () => {
  await ensureRoutesTable();

  const [rows] = await pool.query(`
    SELECT *
    FROM routes
    ORDER BY id ASC
  `);

  return rows.map(mapRouteRow);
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

    const [rows] = await pool.query(
      `
        SELECT *
        FROM routes
        WHERE id = ?
        LIMIT 1
      `,
      [result.insertId]
    );

    return mapRouteRow(rows[0]);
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

  return rows.length > 0 ? mapRouteRow(rows[0]) : null;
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

  if (fields.length === 0) {
    return currentRoute;
  }

  values.push(id);

  await pool.query(
    `
      UPDATE routes
      SET ${fields.join(", ")}
      WHERE id = ?
    `,
    values
  );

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
