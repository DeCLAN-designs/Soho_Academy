jest.mock("../src/config/db.js", () => ({
  query: jest.fn(),
}));

let pool;
let getAssignmentsForDate;

describe("vehicleRouteAssignment.service", () => {
  beforeEach(() => {
    jest.resetModules();
    pool = require("../src/config/db.js");
    ({ getAssignmentsForDate } = require("../src/services/vehicleRouteAssignment.service.js"));
    pool.query.mockReset();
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
  });
});
