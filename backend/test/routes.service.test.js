jest.mock("../src/config/db.js", () => ({
  query: jest.fn(),
}));

const pool = require("../src/config/db.js");
const { listRoutes } = require("../src/services/routes.service.js");

describe("routes.service listRoutes", () => {
  beforeEach(() => {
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
            status: "active",
            createdAt: "2026-12-09 08:00:00",
            updatedAt: "2026-12-09 08:00:00",
          },
        ],
        [],
      ])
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
      ]);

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
        status: "active",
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
});
