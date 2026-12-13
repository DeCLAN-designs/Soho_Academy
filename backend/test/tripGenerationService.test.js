jest.mock("../src/config/db.js", () => ({
  query: jest.fn(),
  getConnection: jest.fn(),
}));

const { createTripWithAttendance } = require("../src/services/tripGenerationService.js");

describe("tripGenerationService", () => {
  test("accepts an active route with lowercase status", async () => {
    const connection = {
      query: jest
        .fn()
        .mockResolvedValueOnce([[{
          id: 1,
          status: "active",
          route_id: "RT-001",
          route_name: "Central Route",
          total_stops: 2,
        }], []])
        .mockResolvedValueOnce([{ insertId: 31 }, []]),
    };

    await expect(
      createTripWithAttendance(connection, {
        routeId: 1,
        vehiclePlate: "KBZ 087G",
        driverName: "Driver",
        assistantName: null,
        departureTime: "2026-12-10 04:30:00",
        expectedReturnTime: "2026-12-10 09:00:00",
        period: "Morning",
        studentAssignments: [],
        userId: 1,
        generationSource: "api",
        targetDate: "2026-12-10",
      })
    ).resolves.toBe(31);

    expect(connection.query).toHaveBeenCalledTimes(2);
    expect(connection.query.mock.calls[1][0]).toContain("INSERT INTO trip_monitoring");
    expect(connection.query.mock.calls[1][1][0]).toMatch(/^TR-20261210-[0-9A-F]{18}$/);
  });
});
