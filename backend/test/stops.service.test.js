jest.mock("../src/config/db.js", () => ({
  query: jest.fn(),
}));

let pool;
let listStops;
let createStop;

describe("stops.service listStops", () => {
  beforeEach(() => {
    jest.resetModules();
    pool = require("../src/config/db.js");
    ({ createStop, listStops } = require("../src/services/stops.service.js"));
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

  test("creates Both stops when the legacy enum has been migrated", async () => {
    const stopColumns = [
      ["id", "int"],
      ["routeId", "int"],
      ["stopOrder", "int"],
      ["stopType", "enum('pickup','dropoff','both')"],
      ["locationName", "varchar(255)"],
      ["address", "text"],
      ["latitude", "decimal"],
      ["longitude", "decimal"],
    ].map(([Field, Type]) => ({ Field, Type }));

    pool.query
      .mockResolvedValueOnce([[], []])
      .mockResolvedValueOnce([stopColumns, []])
      .mockResolvedValueOnce([
        ["id", "routeCode", "routeName"].map((Field) => ({ Field })),
        [],
      ])
      .mockResolvedValueOnce([[{ id: 9, route_id: "RT-001" }], []])
      .mockResolvedValueOnce([{ insertId: 12 }, []])
      .mockResolvedValueOnce([
        [
          {
            id: 12,
            stop_id: "ST-012",
            stop_name: "School Gate",
            stop_type: "both",
            address: "Main Road",
            route_ref: "RT-001",
          },
        ],
        [],
      ]);

    await expect(
      createStop({
        payload: {
          stopName: "School Gate",
          stopType: "Both",
          address: "Main Road",
          routeId: "RT-001",
          sequenceOrder: 2,
        },
      })
    ).resolves.toMatchObject({ stopType: "Both", stopName: "School Gate" });

    expect(pool.query.mock.calls[4][0]).toContain("INSERT INTO stops");
    expect(pool.query.mock.calls[4][1]).toEqual([
      "School Gate",
      "both",
      "Main Road",
      null,
      null,
      2,
      9,
    ]);
  });

  test("resolves a route by its name when the submitted route identifier is a name", async () => {
    const stopColumns = [
      ["id", "int"],
      ["routeId", "int"],
      ["stopOrder", "int"],
      ["stopType", "enum('pickup','dropoff','both')"],
      ["locationName", "varchar(255)"],
      ["address", "text"],
    ].map(([Field, Type]) => ({ Field, Type }));

    pool.query
      .mockResolvedValueOnce([[], []])
      .mockResolvedValueOnce([stopColumns, []])
      .mockResolvedValueOnce([
        ["id", "routeCode", "routeName"].map((Field) => ({ Field })),
        [],
      ])
      .mockResolvedValueOnce([[], []])
      .mockResolvedValueOnce([[{ id: 9 }], []])
      .mockResolvedValueOnce([{ insertId: 12 }, []])
      .mockResolvedValueOnce([
        [
          {
            id: 12,
            stop_id: "ST-012",
            stop_name: "Langata Gate",
            stop_type: "pickup",
            address: "Main Road",
            route_ref: "RT-009",
          },
        ],
        [],
      ]);

    await expect(
      createStop({
        payload: {
          stopName: "Langata Gate",
          stopType: "Pickup",
          address: "Main Road",
          routeId: "Langata Primary",
          sequenceOrder: 1,
        },
      })
    ).resolves.toMatchObject({ stopName: "Langata Gate" });

    expect(pool.query.mock.calls[4][0]).toContain("`routeName` = ?");
    expect(pool.query.mock.calls[4][1]).toEqual(["Langata Primary"]);
    expect(pool.query.mock.calls[5][1]).toContain(9);
  });

  test("rejects Both stops until the legacy enum migration is applied", async () => {
    const stopColumns = [
      ["id", "int"],
      ["routeId", "int"],
      ["stopOrder", "int"],
      ["stopType", "enum('pickup','dropoff')"],
      ["locationName", "varchar(255)"],
      ["address", "text"],
    ].map(([Field, Type]) => ({ Field, Type }));

    pool.query
      .mockResolvedValueOnce([[], []])
      .mockResolvedValueOnce([stopColumns, []])
      .mockResolvedValueOnce([
        ["id", "routeCode", "routeName"].map((Field) => ({ Field })),
        [],
      ])
      .mockResolvedValueOnce([[{ id: 9, route_id: "RT-001" }], []]);

    await expect(
      createStop({
        payload: {
          stopName: "School Gate",
          stopType: "Both",
          address: "Main Road",
          routeId: "RT-001",
          sequenceOrder: 2,
        },
      })
    ).rejects.toMatchObject({ code: "INVALID_STOP_TYPE" });

    expect(pool.query).not.toHaveBeenCalledWith(
      expect.stringContaining("INSERT INTO stops"),
      expect.anything()
    );
  });
});
