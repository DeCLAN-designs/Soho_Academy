jest.mock("../src/config/db.js", () => ({
  query: jest.fn(),
}));

let pool;
let createStudentAssignment;
let listStudentAssignments;
let updateStudentAssignment;

describe("studentAssignments.service", () => {
  beforeEach(() => {
    jest.resetModules();
    pool = require("../src/config/db.js");
    ({ createStudentAssignment, listStudentAssignments, updateStudentAssignment } = require("../src/services/studentAssignments.service.js"));
    pool.query.mockReset();
  });

  test("lists assignments with stop names from the legacy camelCase schema", async () => {
    pool.query
      .mockResolvedValueOnce([
        ["id", "routeId", "stopType", "locationName"].map((Field) => ({ Field })),
        [],
      ])
      .mockResolvedValueOnce([
        [
          {
            id: 1,
            student_id: 12,
            student_name: "Alex Student",
            admission_number: "A-12",
            grade: "5",
            stream: "Blue",
            route_id: 4,
            route_name: "RT-004",
            stop_id: 8,
            stop_name: "School Gate",
            trip_type: "Morning",
            status: "Active",
            effective_from: "2026-01-01",
            effective_to: null,
            assigned_at: "2026-01-01 08:00:00",
            assigned_by_user_id: 3,
          },
        ],
        [],
      ]);

    await expect(listStudentAssignments()).resolves.toMatchObject([
      {
        id: 1,
        stopId: 8,
        stopName: "School Gate",
      },
    ]);

    expect(pool.query.mock.calls[1][0]).toContain("st.`locationName` AS stop_name");
  });

  test("validates assignment stops against legacy routeId without requiring soft deletes", async () => {
    pool.query
      .mockResolvedValueOnce([[{ id: 12 }], []])
      .mockResolvedValueOnce([[{ id: 4 }], []])
      .mockResolvedValueOnce([
        ["id", "routeId", "stopType", "locationName"].map((Field) => ({ Field })),
        [],
      ])
      .mockResolvedValueOnce([[{ id: 8, route_id: 4 }], []])
      .mockResolvedValueOnce([[], []])
      .mockResolvedValueOnce([{ insertId: 17 }, []])
      .mockResolvedValueOnce([[{ id: 17 }], []])
      .mockResolvedValueOnce([
        [
          {
            id: 17,
            student_id: 12,
            student_name: "Alex Student",
            admission_number: "A-12",
            grade: "5",
            stream: "Blue",
            route_id: 4,
            route_name: "RT-004",
            stop_id: 8,
            stop_name: "School Gate",
            trip_type: "Both",
            status: "Active",
            effective_from: "2026-01-01",
            effective_to: null,
            assigned_at: "2026-01-01 08:00:00",
            assigned_by_user_id: 3,
          },
        ],
        [],
      ]);

    await expect(
      createStudentAssignment({
        payload: {
          studentId: 12,
          routeId: 4,
          stopId: 8,
          assignedByUserId: 3,
        },
      })
    ).resolves.toMatchObject({ stopName: "School Gate" });

    expect(pool.query.mock.calls[3][0]).toContain("`routeId` AS route_id");
    expect(pool.query.mock.calls[3][0]).not.toContain("deleted_at");
  });

  test("does not allow a student who already has an assignment to be assigned again", async () => {
    pool.query
      .mockResolvedValueOnce([[{ id: 12 }], []])
      .mockResolvedValueOnce([[{ id: 4 }], []])
      .mockResolvedValueOnce([
        ["id", "routeId", "stopType", "locationName"].map((Field) => ({ Field })),
        [],
      ])
      .mockResolvedValueOnce([[{ id: 8, route_id: 4 }], []])
      .mockResolvedValueOnce([[{ id: 17 }], []]);

    await expect(
      createStudentAssignment({
        payload: {
          studentId: 12,
          routeId: 4,
          stopId: 8,
        },
      })
    ).rejects.toMatchObject({
      code: "STUDENT_ALREADY_ASSIGNED",
    });

    expect(pool.query).toHaveBeenCalledTimes(5);
    expect(pool.query.mock.calls[4][0]).toContain("WHERE student_id = ?");
  });

  test("allows editing the current assignment without treating its student as a new assignment", async () => {
    const assignment = {
      id: 17,
      student_id: 12,
      student_name: "Alex Student",
      admission_number: "A-12",
      grade: "5",
      stream: "Blue",
      route_id: 4,
      route_name: "RT-004",
      stop_id: 8,
      stop_name: "School Gate",
      trip_type: "Both",
      status: "Active",
      effective_from: "2026-01-01",
      effective_to: null,
    };

    pool.query
      .mockResolvedValueOnce([
        ["id", "routeId", "stopType", "locationName"].map((Field) => ({ Field })),
        [],
      ])
      .mockResolvedValueOnce([[assignment], []])
      .mockResolvedValueOnce([[{ id: 12 }], []])
      .mockResolvedValueOnce([[{ id: 4 }], []])
      .mockResolvedValueOnce([[{ id: 8, route_id: 4 }], []])
      .mockResolvedValueOnce([{ affectedRows: 1 }, []])
      .mockResolvedValueOnce([[assignment], []]);

    await expect(
      updateStudentAssignment({
        id: 17,
        payload: { status: "Inactive" },
      })
    ).resolves.toMatchObject({ id: 17, studentId: 12 });

    expect(pool.query.mock.calls[5][0]).toContain("UPDATE student_route_assignment SET status = ?");
  });
});
