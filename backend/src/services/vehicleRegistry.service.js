const pool = require("../config/db.js");

const ensureVehicleRegistered = async (plate) => {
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
    error.code = "VEHICLE_NOT_REGISTERED";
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

module.exports = { ensureVehicleRegistered };
