jest.mock("../src/config/db.js", () => ({
  query: jest.fn(),
  getConnection: jest.fn(),
}));

let pool;
let connection;
let createVehicles;

const makeVehicle = (plateNumber) => ({
  plateNumber,
  model: "Toyota Coaster",
  type: "Coaster",
  year: 2020,
  capacity: 25,
  color: "Yellow",
  fuelType: "Diesel",
  status: "Active",
});

describe("fleet.service bulk vehicle registration", () => {
  beforeEach(() => {
    jest.resetModules();
    pool = require("../src/config/db.js");
    ({ createVehicles } = require("../src/services/fleet.service.js"));
    pool.query.mockReset().mockResolvedValue([[], []]);

    connection = {
      beginTransaction: jest.fn().mockResolvedValue(undefined),
      query: jest.fn().mockResolvedValue([[], []]),
      commit: jest.fn().mockResolvedValue(undefined),
      rollback: jest.fn().mockResolvedValue(undefined),
      release: jest.fn(),
    };
    pool.getConnection.mockReset().mockResolvedValue(connection);
  });

  test("creates number plates and vehicle details in one transaction", async () => {
    const vehicles = [makeVehicle("KBZ 087G"), makeVehicle("KEA 001A")];

    const created = await createVehicles({ vehicles });

    expect(created).toHaveLength(2);
    expect(connection.beginTransaction).toHaveBeenCalledTimes(1);
    expect(connection.query).toHaveBeenCalledTimes(4);
    expect(connection.query.mock.calls[0][0]).toContain("INSERT INTO number_plates");
    expect(connection.query.mock.calls[1][0]).toContain("INSERT INTO vehicle_details");
    expect(connection.query.mock.calls[0][1]).toEqual(["KBZ 087G", "active"]);
    expect(connection.commit).toHaveBeenCalledTimes(1);
    expect(connection.rollback).not.toHaveBeenCalled();
    expect(connection.release).toHaveBeenCalledTimes(1);
  });

  test("rolls the batch back if a plate already exists", async () => {
    const duplicateError = new Error("duplicate");
    duplicateError.code = "ER_DUP_ENTRY";
    connection.query.mockRejectedValueOnce(duplicateError);

    await expect(createVehicles({ vehicles: [makeVehicle("KBZ 087G")] }))
      .rejects.toMatchObject({ code: "PLATE_NUMBER_EXISTS" });

    expect(connection.rollback).toHaveBeenCalledTimes(1);
    expect(connection.commit).not.toHaveBeenCalled();
    expect(connection.release).toHaveBeenCalledTimes(1);
  });

  test("rejects duplicate plates within the submitted batch", async () => {
    await expect(createVehicles({
      vehicles: [makeVehicle("KBZ 087G"), makeVehicle("kbz087g")],
    })).rejects.toMatchObject({ code: "DUPLICATE_PLATE_IN_BATCH" });

    expect(pool.getConnection).not.toHaveBeenCalled();
  });
});
