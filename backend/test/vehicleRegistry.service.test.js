jest.mock("../src/config/db.js", () => ({
  query: jest.fn(),
}));

let pool;
let ensureVehicleRegistered;

describe("vehicleRegistry.service", () => {
  beforeEach(() => {
    jest.resetModules();
    pool = require("../src/config/db.js");
    ({ ensureVehicleRegistered } = require("../src/services/vehicleRegistry.service.js"));
    pool.query.mockReset();
  });

  test("returns an existing fleet vehicle without changing it", async () => {
    pool.query.mockResolvedValueOnce([[{ plate_number: "KBZ 087G" }], []]);

    await expect(ensureVehicleRegistered("KBZ 087G")).resolves.toBe("KBZ 087G");
    expect(pool.query).toHaveBeenCalledTimes(1);
  });

  test("creates a fleet vehicle from saved vehicle details when missing", async () => {
    pool.query
      .mockResolvedValueOnce([[], []])
      .mockResolvedValueOnce([
        [{
          plate_number: "KBZ 087G",
          model: "School Bus",
          type: "School Bus",
          year: 2020,
          capacity: 30,
          fuelType: "Diesel",
          status: "Active",
          mileage: 1200,
        }],
        [],
      ])
      .mockResolvedValueOnce([{ insertId: 7 }, []]);

    await expect(ensureVehicleRegistered("kbz 087g")).resolves.toBe("KBZ 087G");
    expect(pool.query.mock.calls[2][1]).toEqual([
      "KBZ 087G",
      "active",
      30,
      "Bus",
      "School Bus",
      2020,
      "diesel",
      1200,
    ]);
  });

  test("rejects a plate without a fleet vehicle or saved details", async () => {
    pool.query
      .mockResolvedValueOnce([[], []])
      .mockResolvedValueOnce([[], []]);

    await expect(ensureVehicleRegistered("KBZ 087G")).rejects.toMatchObject({
      code: "VEHICLE_NOT_REGISTERED",
    });
  });
});
