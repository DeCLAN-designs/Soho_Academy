jest.mock("../src/config/db.js", () => ({
  query: jest.fn(),
}));

let pool;
let listStops;

describe("stops.service listStops", () => {
  beforeEach(() => {
    jest.resetModules();
    pool = require("../src/config/db.js");
    ({ listStops } = require("../src/services/stops.service.js"));
    pool.query.mockReset();
  });

  test("reads stops from the deployed camelCase schema", async () => {
    pool.query
      .mockResolvedValueOnce([[], []])
      .mockResolvedValueOnce([
        [
          "id",
          "routeId",
          "stopOrder",
          "stopType",
          "locationName",
          "address",
          "latitude",
          "longitude",
          "createdAt",
          "updatedAt",
        ].map((Field) => ({ Field })),
        [],
      ])
      .mockResolvedValueOnce([
        ["id", "routeCode", "routeName"].map((Field) => ({ Field })),
        [],
      ])
      .mockResolvedValueOnce([
        [
          {
            id: 3,
            stop_id: "ST-003",
            stop_name: "Toi Market",
            stop_type: "pickup",
            address: "Toi Market",
            landmark: null,
            latitude: null,
            longitude: null,
            sequence_order: 2,
            students_assigned: 0,
            status: "Active",
            created_at: "2026-12-09 08:00:00",
            updated_at: "2026-12-09 08:00:00",
            route_ref: "RT-001",
            route_name: "Kilimani",
          },
        ],
        [],
      ]);

    await expect(listStops()).resolves.toEqual([
      {
        id: 3,
        stopId: "ST-003",
        stopName: "Toi Market",
        stopType: "Pickup",
        routeId: "RT-001",
        routeName: "Kilimani",
        address: "Toi Market",
        landmark: null,
        latitude: null,
        longitude: null,
        sequenceOrder: 2,
        studentsAssigned: 0,
        status: "Active",
        createdAt: "2026-12-09 08:00:00",
        updatedAt: "2026-12-09 08:00:00",
      },
    ]);

    expect(pool.query.mock.calls[3][0]).toContain("s.`locationName` AS stop_name");
    expect(pool.query.mock.calls[3][0]).not.toContain("s.stop_id");
    expect(pool.query.mock.calls[3][0]).toContain("s.`routeId`");
  });
});
