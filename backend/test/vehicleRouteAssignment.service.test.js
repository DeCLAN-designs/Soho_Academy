jest.mock("../src/config/db.js", () => ({
  query: jest.fn(),
  getConnection: jest.fn(),
}));

jest.mock("../src/services/vehicleRegistry.service.js", () => ({
  ensureVehicleRegistered: jest.fn(),
}));

let pool;
let getAssignmentsForDate;
let createAssignment;
let ensureVehicleRegistered;
let connection;

describe("vehicleRouteAssignment.service", () => {
  beforeEach(() => {
    jest.resetModules();
    pool = require("../src/config/db.js");
    ensureVehicleRegistered = require("../src/services/vehicleRegistry.service.js").ensureVehicleRegistered;
    ({ getAssignmentsForDate, createAssignment } = require("../src/services/vehicleRouteAssignment.service.js"));
    pool.query.mockReset();
    pool.getConnection.mockReset();
    ensureVehicleRegistered.mockReset();
    connection = {
      beginTransaction: jest.fn(),
      query: jest.fn(),
      commit: jest.fn(),
      rollback: jest.fn(),
      release: jest.fn(),
    };
    pool.getConnection.mockResolvedValue(connection);
  });

  test.each([
    {
      columns: ["route_name", "route_id"],
      expectedName: "r.`route_name` AS route_name",
      expectedCode: "r.`route_id` AS route_code",
    },
    {
      columns: ["routeName", "routeCode"],
      expectedName: "r.`routeName` AS route_name",
      expectedCode: "r.`routeCode` AS route_code",
    },
  ])("lists assignments with supported route columns", async ({ columns, expectedName, expectedCode }) => {
    pool.query
      .mockResolvedValueOnce([columns.map((Field) => ({ Field })), []])
      .mockResolvedValueOnce([
        [
          {
            id: 1,
            vehicle_plate: "BUS-001",
            route_id: 4,
            route_name: "Central Route",
            route_code: "RT-004",
            time_period: "Morning",
            driver_user_id: null,
            assistant_user_id: null,
            effective_from: "2026-01-01",
            effective_to: null,
            status: "Active",
            notes: null,
          },
        ],
        [],
      ]);

    await expect(getAssignmentsForDate({ date: "2026-01-10" })).resolves.toMatchObject([
      {
        id: 1,
        routeName: "Central Route",
        routeCode: "RT-004",
      },
    ]);

    const assignmentQuery = pool.query.mock.calls[1][0];
    expect(assignmentQuery).toContain(expectedName);
    expect(assignmentQuery).toContain(expectedCode);
    expect(assignmentQuery).toContain(`ORDER BY vra.time_period, ${expectedName.split(" AS ")[0]}`);
    expect(assignmentQuery).toContain("LOWER(r.status) = 'active'");
  });

  test("registers the selected vehicle before creating its route assignment", async () => {
    ensureVehicleRegistered.mockResolvedValueOnce("KBZ 087G");
    connection.query.mockResolvedValueOnce([{ insertId: 3 }, []]);

    await expect(
      createAssignment({
        payload: {
          vehiclePlate: "kbz 087g",
          routeId: 4,
          timePeriod: "Both",
        },
        userId: 1,
      })
    ).resolves.toMatchObject({ vehiclePlate: "KBZ 087G" });

    expect(ensureVehicleRegistered).toHaveBeenCalledWith("kbz 087g");
    expect(connection.query.mock.calls[0][1][0]).toBe("KBZ 087G");
    expect(connection.commit).toHaveBeenCalledTimes(1);
  });

  test("rejects a staff member already assigned to another vehicle during overlapping dates", async () => {
    ensureVehicleRegistered.mockResolvedValueOnce("KBZ 087G");
    connection.query
      .mockResolvedValueOnce([[{ id: 7, role: "Driver" }], []])
      .mockResolvedValueOnce([[
        { vehicle_plate: "BUS-002", driver_user_id: 7, assistant_user_id: null },
      ], []]);

    await expect(
      createAssignment({
        payload: {
          vehiclePlate: "KBZ 087G",
          routeId: 4,
          timePeriod: "Both",
          driverUserId: 7,
          effectiveFrom: "2026-01-10",
        },
        userId: 1,
      })
    ).rejects.toMatchObject({
      code: "STAFF_ALREADY_ASSIGNED",
      message: expect.stringContaining("BUS-002"),
    });

    expect(connection.rollback).toHaveBeenCalledTimes(1);
    expect(connection.commit).not.toHaveBeenCalled();
  });

  test("rejects a staff member whose profile is assigned to another plate", async () => {
    ensureVehicleRegistered.mockResolvedValueOnce("KBZ 087G");
    connection.query.mockResolvedValueOnce([[
      { id: 7, role: "Driver", numberPlate: "BUS-002" },
    ], []]);

    await expect(
      createAssignment({
        payload: {
          vehiclePlate: "KBZ 087G",
          routeId: 4,
          timePeriod: "Both",
          driverUserId: 7,
          effectiveFrom: "2026-01-10",
        },
        userId: 1,
      })
    ).rejects.toMatchObject({
      code: "STAFF_ALREADY_ASSIGNED",
      message: expect.stringContaining("BUS-002"),
    });

    expect(connection.rollback).toHaveBeenCalledTimes(1);
    expect(connection.commit).not.toHaveBeenCalled();
  });
});
