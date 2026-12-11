jest.mock("../src/config/db.js", () => ({
  query: jest.fn(),
}));

let pool;
let createRoute;
let listRoutes;
let updateRoute;

describe("routes.service listRoutes", () => {
  beforeEach(() => {
    jest.resetModules();
    pool = require("../src/config/db.js");
    ({ createRoute, listRoutes, updateRoute } = require("../src/services/routes.service.js"));
    pool.query.mockReset();
  });

  test("normalizes routes from the legacy camelCase schema", async () => {
    pool.query
      .mockResolvedValueOnce([[], []])
      .mockResolvedValueOnce([
        [
          {
            id: 7,
            routeCode: "RT-007",
            routeName: "North Route",
            description: "Morning pickup",
            status: "Active",
            createdAt: "2026-12-09 08:00:00",
            updatedAt: "2026-12-09 08:00:00",
          },
        ],
        [],
      ])
      .mockResolvedValueOnce([
        ["id", "routeId", "plate_number", "driverUserId", "assistantUserId", "status"].map((Field) => ({ Field })),
        [],
      ])
      .mockResolvedValueOnce([[], []])
      .mockResolvedValueOnce([
        [
          {
            id: 8,
            route_id: "RT-008",
            route_name: "South Route",
            status: "Active",
          },
        ],
        [],
      ])
      .mockResolvedValueOnce([
        ["id", "routeId", "plate_number", "driverUserId", "assistantUserId", "status"].map((Field) => ({ Field })),
        [],
      ])
      .mockResolvedValueOnce([[], []]);

    await expect(listRoutes()).resolves.toEqual([
      {
        id: 7,
        routeId: "RT-007",
        routeName: "North Route",
        description: "Morning pickup",
        vehiclePlate: null,
        vehicleModel: null,
        assignedDriver: null,
        assignedAssistant: null,
        totalStops: 0,
        status: "Active",
        createdAt: "2026-12-09 08:00:00",
        updatedAt: "2026-12-09 08:00:00",
      },
    ]);

    expect(pool.query.mock.calls[1][0]).toContain("SELECT *");

    await expect(listRoutes()).resolves.toEqual([
      {
        id: 8,
        routeId: "RT-008",
        routeName: "South Route",
        description: undefined,
        vehiclePlate: null,
        vehicleModel: null,
        assignedDriver: null,
        assignedAssistant: null,
        totalStops: 0,
        status: "Active",
        createdAt: undefined,
        updatedAt: undefined,
      },
    ]);
  });

  test("inserts routes using the legacy column names", async () => {
    pool.query
      .mockResolvedValueOnce([[], []])
      .mockResolvedValueOnce([
        [
          "id",
          "routeCode",
          "routeName",
          "description",
          "vehicle_plate",
          "vehicle_model",
          "assigned_driver",
          "assigned_assistant",
          "total_stops",
          "status",
          "createdByUserId",
        ].map((Field) => ({ Field })),
        [],
      ])
      .mockResolvedValueOnce([[{ next_id: 4 }], []])
      .mockResolvedValueOnce([{ insertId: 12 }, []])
      .mockResolvedValueOnce([
        [
          {
            id: 12,
            routeCode: "RT-004",
            routeName: "East Route",
            description: "Market pickup",
            vehicle_plate: "KBN 876F",
            vehicle_model: "QDF",
            assigned_driver: "Cynthia Ruthrock",
            assigned_assistant: "",
            total_stops: 0,
            status: "Active",
          },
        ],
        [],
      ]);

    await expect(
      createRoute({
        payload: {
          routeName: "East Route",
          description: "Market pickup",
          vehiclePlate: "KBN 876F",
          vehicleModel: "QDF",
          assignedDriver: "Cynthia Ruthrock",
          assignedAssistant: "",
          status: "Active",
          createdByUserId: 5,
        },
      })
    ).resolves.toMatchObject({
      id: 12,
      routeId: "RT-004",
      routeName: "East Route",
    });

    const insertCall = pool.query.mock.calls[3];
    expect(insertCall[0]).toContain("`routeCode`");
    expect(insertCall[0]).toContain("`routeName`");
    expect(insertCall[0]).not.toContain("`route_id`");
    expect(insertCall[1]).toContain(5);
  });

  test("returns active relational assignments with route details", async () => {
    pool.query
      .mockResolvedValueOnce([[], []])
      .mockResolvedValueOnce([
        [
          {
            id: 7,
            routeCode: "RT-007",
            routeName: "North Route",
            status: "active",
          },
        ],
        [],
      ])
      .mockResolvedValueOnce([
        ["id", "routeId", "plate_number", "driverUserId", "assistantUserId", "status"].map((Field) => ({ Field })),
        [],
      ])
      .mockResolvedValueOnce([
        [
          {
            route_id: 7,
            vehicle_plate: "KBN 876F",
            assigned_driver: "Cynthia Ruthrock",
            assigned_assistant: "Alex Assistant",
          },
        ],
        [],
      ]);

    await expect(listRoutes()).resolves.toMatchObject([
      {
        id: 7,
        vehiclePlate: "KBN 876F",
        assignedDriver: "Cynthia Ruthrock",
        assignedAssistant: "Alex Assistant",
      },
    ]);
  });

  test("registers fleet vehicles before storing route assignments", async () => {
    pool.query
      .mockResolvedValueOnce([[], []])
      .mockResolvedValueOnce([
        ["id", "routeCode", "routeName", "description", "createdByUserId", "status"].map((Field) => ({ Field })),
        [],
      ])
      .mockResolvedValueOnce([[{ next_id: 8 }], []])
      .mockResolvedValueOnce([{ insertId: 12 }, []])
      .mockResolvedValueOnce([
        ["id", "routeId", "plate_number", "driverUserId", "assistantUserId", "status", "createdByUserId"].map((Field) => ({ Field })),
        [],
      ])
      .mockResolvedValueOnce([[], []])
      .mockResolvedValueOnce([
        [
          {
            plate_number: "KBN 876F",
            model: "QDF",
            type: "School Bus",
            year: 2018,
            capacity: 50,
            fuelType: "Diesel",
            status: "Active",
            mileage: 1200,
          },
        ],
        [],
      ])
      .mockResolvedValueOnce([{ insertId: 25 }, []])
      .mockResolvedValueOnce([[{ id: 21 }], []])
      .mockResolvedValueOnce([[{ id: 22 }], []])
      .mockResolvedValueOnce([[], []])
      .mockResolvedValueOnce([{ insertId: 30 }, []])
      .mockResolvedValueOnce([
        [
          {
            id: 12,
            routeCode: "RT-008",
            routeName: "West Route",
            description: "School pickup",
            status: "Active",
          },
        ],
        [],
      ])
      .mockResolvedValueOnce([
        [
          {
            route_id: 12,
            vehicle_plate: "KBN 876F",
            assigned_driver: "Cynthia Ruthrock",
            assigned_assistant: "Alex Assistant",
          },
        ],
        [],
      ]);

    await expect(
      createRoute({
        payload: {
          routeName: "West Route",
          description: "School pickup",
          vehiclePlate: "KBN 876F",
          assignedDriver: "Cynthia Ruthrock",
          assignedAssistant: "Alex Assistant",
          status: "Active",
          createdByUserId: 5,
        },
      })
    ).resolves.toMatchObject({
      id: 12,
      vehiclePlate: "KBN 876F",
      assignedDriver: "Cynthia Ruthrock",
      assignedAssistant: "Alex Assistant",
    });

    expect(pool.query.mock.calls[7][0]).toContain("INSERT INTO vehicles");
    expect(pool.query.mock.calls[7][1]).toEqual([
      "KBN 876F",
      "active",
      50,
      "Bus",
      "QDF",
      2018,
      "diesel",
      1200,
    ]);
    expect(pool.query.mock.calls[11][0]).toContain("INSERT INTO route_assignments");
    expect(pool.query.mock.calls[11][1]).toEqual([12, "KBN 876F", 21, 22, "active", 5]);
  });

  test("normalizes lowercase route statuses for the editor and accepts them on update", async () => {
    pool.query
      .mockResolvedValueOnce([[], []])
      .mockResolvedValueOnce([
        ["id", "route_name", "route_id", "description", "vehicle_plate", "assigned_driver", "assigned_assistant", "status"].map((Field) => ({ Field })),
        [],
      ])
      .mockResolvedValueOnce([
        [{
          id: 1,
          route_name: "Central Route",
          route_id: "RT-001",
          description: "",
          vehicle_plate: "KBZ 087G",
          assigned_driver: "Driver One",
          assigned_assistant: "",
          status: "active",
        }],
        [],
      ])
      .mockResolvedValueOnce([{ affectedRows: 1 }, []])
      .mockResolvedValueOnce([
        [{
          id: 1,
          route_name: "Central Route",
          route_id: "RT-001",
          description: "",
          vehicle_plate: "KBZ 087G",
          assigned_driver: "Driver One",
          assigned_assistant: "",
          status: "active",
        }],
        [],
      ]);

    await expect(
      updateRoute({ id: 1, payload: { status: "active" } })
    ).resolves.toMatchObject({ status: "Active" });

    expect(pool.query.mock.calls[3][0]).toContain("UPDATE routes");
    expect(pool.query.mock.calls[3][1]).toEqual(["Active", 1]);
  });
});
