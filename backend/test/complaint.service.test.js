jest.mock("../src/config/db.js", () => ({
  query: jest.fn(),
}));
jest.mock("../src/services/auth.service.js", () => ({
  ensureUsersTable: jest.fn().mockResolvedValue(undefined),
}));
jest.mock("../src/services/r2.service.js", () => ({
  deleteFilesFromR2: jest.fn(),
  uploadFilesToR2: jest.fn(),
}));

let pool;
let listComplaintReportsByUser;

describe("complaint.service report schema compatibility", () => {
  beforeEach(() => {
    jest.resetModules();
    pool = require("../src/config/db.js");
    ({ listComplaintReportsByUser } = require("../src/services/complaint.service.js"));
    pool.query.mockReset();
  });

  test("reads reports from the reportedBy and plate_number schema", async () => {
    pool.query
      .mockResolvedValueOnce([[], []])
      .mockResolvedValueOnce([[], []])
      .mockResolvedValueOnce([[], []])
      .mockResolvedValueOnce([
        [
          "id",
          "reportedBy",
          "contactPhoneNumber",
          "plate_number",
          "timing",
          "tripNumber",
          "complaintType",
          "learnerName",
          "details",
          "status",
          "createdByUserId",
          "createdAt",
          "updatedAt",
        ].map((Field) => ({ Field })),
        [],
      ])
      .mockResolvedValueOnce([
        [
          {
            id: 4,
            requestedBy: "Morgan User",
            contactPhoneNumber: "0700000000",
            numberPlate: "KBN 876F",
            timing: "Morning",
            tripNumber: 1,
            complaintType: "Driver Conduct",
            learnerName: null,
            details: "Unsafe driving",
            confirmedBy: null,
            status: "submitted",
            createdByUserId: 6,
            createdAt: "2026-12-09 10:00:00",
            updatedAt: "2026-12-09 10:00:00",
          },
        ],
        [],
      ])
      .mockResolvedValueOnce([[], []]);

    await expect(listComplaintReportsByUser({ createdByUserId: 6 })).resolves.toEqual([
      {
        id: 4,
        requestedBy: "Morgan User",
        contactPhoneNumber: "0700000000",
        numberPlate: "KBN 876F",
        timing: "Morning",
        tripNumber: 1,
        complaintType: "Driver Conduct",
        learnerName: null,
        details: "Unsafe driving",
        confirmedBy: null,
        status: "submitted",
        createdByUserId: 6,
        createdAt: "2026-12-09 10:00:00",
        updatedAt: "2026-12-09 10:00:00",
        attachment: null,
      },
    ]);

    const listQuery = pool.query.mock.calls[4][0];
    expect(listQuery).toContain("`reportedBy` AS `requestedBy`");
    expect(listQuery).toContain("`plate_number` AS `numberPlate`");
    expect(listQuery).toContain("NULL AS `confirmedBy`");
  });
});
