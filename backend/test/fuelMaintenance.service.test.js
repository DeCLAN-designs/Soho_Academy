jest.mock("../src/config/db.js", () => ({
  query: jest.fn(),
}));

jest.mock("../src/services/auth.service.js", () => ({
  ensureUsersTable: jest.fn().mockResolvedValue(undefined),
}));

let pool;
let service;
let requestRecord;

const requestRow = () => ({
  ...requestRecord,
  reviewedByUserId: requestRecord.confirmedByUserId,
  reviewedByName: requestRecord.confirmedByUserId ? "Taylor Manager" : null,
});

describe("fuelMaintenance.service decisions", () => {
  beforeEach(() => {
    jest.resetModules();
    pool = require("../src/config/db.js");
    service = require("../src/services/fuelMaintenance.service.js");
    pool.query.mockReset();

    requestRecord = {
      id: 123,
      requestDate: "2026-12-13",
      requestTime: "08:30:00",
      numberPlate: "KBZ 087G",
      currentMileage: 102000,
      requestType: "Fuel",
      requestedBy: "Morgan Staff",
      category: "Fuels & Oils",
      description: "Fuel request",
      amount: 8000,
      confirmedBy: null,
      confirmedByUserId: null,
      confirmationStatus: "PENDING",
      confirmedAt: null,
      status: "Pending",
      createdByUserId: 7,
      createdAt: "2026-12-13 08:30:00",
      updatedAt: "2026-12-13 08:30:00",
    };

    pool.query.mockImplementation(async (query, params = []) => {
      if (query.includes("SELECT COLUMN_NAME, IS_NULLABLE")) {
        return [[{ COLUMN_NAME: "requestTime", IS_NULLABLE: "NO" }], []];
      }

      if (query.includes("SELECT COLUMN_NAME, COLUMN_TYPE")) {
        return [[{
          COLUMN_NAME: "status",
          COLUMN_TYPE: "enum('Pending','Approved','Rejected','Completed')",
        }], []];
      }

      if (query.includes("SELECT COLUMN_NAME") && query.includes("information_schema.COLUMNS")) {
        return [[
          "confirmedBy",
          "confirmedByUserId",
          "confirmationStatus",
          "confirmedAt",
          "status",
        ].map((COLUMN_NAME) => ({ COLUMN_NAME })), []];
      }

      if (query.includes("SELECT IS_NULLABLE")) {
        return [[{ IS_NULLABLE: "YES" }], []];
      }

      if (query.includes("SELECT id, firstName, lastName, role, numberPlate")) {
        return [[{
          id: 7,
          firstName: "Morgan",
          lastName: "Staff",
          role: "Bus Assistant",
          numberPlate: "KBZ 087G",
        }], []];
      }

      if (query.includes("SELECT plate_number")) {
        return [[{ plate_number: "KBZ 087G" }], []];
      }

      if (query.includes("INSERT INTO fuel_maintenance_requests")) {
        return [{ insertId: requestRecord.id }, []];
      }

      if (query.includes("SET\n          status = ?")) {
        requestRecord.status = params[0];
        requestRecord.confirmedBy = null;
        requestRecord.confirmedByUserId = params[1];
        requestRecord.confirmationStatus = params[2];
        requestRecord.confirmedAt = "2026-12-13 09:00:00";
        return [{ affectedRows: 1 }, []];
      }

      if (query.includes("SELECT") && query.includes("FROM fuel_maintenance_requests fmr")) {
        return [[requestRow()], []];
      }

      return [[], []];
    });
  });

  test("creates a bus-assistant request without a staff-entered confirmer", async () => {
    const request = await service.createFuelMaintenanceRequest({
      createdByUserId: 7,
      payload: {
        requestDate: "2026-12-13",
        requestTime: "08:30",
        numberPlate: "KBZ 087G",
        currentMileage: 102000,
        requestType: "Fuel",
        category: "Fuels & Oils",
        description: "Fuel request",
        amount: 8000,
        confirmedBy: "Untrusted submitted name",
      },
    });

    const createTableQuery = pool.query.mock.calls.find(([query]) =>
      query.includes("CREATE TABLE IF NOT EXISTS fuel_maintenance_requests")
    )[0];
    const insertCall = pool.query.mock.calls.find(([query]) =>
      query.includes("INSERT INTO fuel_maintenance_requests")
    );

    expect(createTableQuery).toContain("confirmedBy VARCHAR(255) NULL");
    expect(createTableQuery).toContain("status ENUM('Pending', 'Approved', 'Rejected', 'Completed')");
    expect(createTableQuery).toContain("idx_confirmed_by_user");
    expect(insertCall[0]).not.toContain("confirmedBy,");
    expect(insertCall[1]).not.toContain("Untrusted submitted name");
    expect(request).toMatchObject({
      status: "Pending",
      reviewedByUserId: null,
      reviewedByName: null,
      decisionAt: null,
    });
    expect(request).not.toHaveProperty("confirmedBy");
  });

  test.each([
    ["Approved", "CONFIRMED"],
    ["Rejected", "REJECTED"],
  ])("records the manager and decision time for %s requests", async (status, confirmationStatus) => {
    const request = await service.updateFuelMaintenanceRequestStatus({
      requestId: requestRecord.id,
      status,
      userId: 45,
      role: "Fuel Manager",
    });

    const decisionUpdate = pool.query.mock.calls.find(([query]) =>
      query.includes("SET\n          status = ?")
    );

    expect(decisionUpdate[0]).toContain("confirmedByUserId = ?");
    expect(decisionUpdate[0]).toContain("confirmedAt = NOW()");
    expect(decisionUpdate[1]).toEqual([status, 45, confirmationStatus, requestRecord.id]);
    expect(request).toMatchObject({
      status,
      reviewedByUserId: 45,
      reviewedByName: "Taylor Manager",
      decisionAt: "2026-12-13 09:00:00",
    });
  });

  test("returns pending and decided requests to managers", async () => {
    await expect(
      service.listFuelMaintenanceRequests({
        userId: 45,
        role: "Fuel Manager",
      })
    ).resolves.toMatchObject([
      {
        id: requestRecord.id,
        status: "Pending",
        reviewedByName: null,
      },
    ]);
  });
});
