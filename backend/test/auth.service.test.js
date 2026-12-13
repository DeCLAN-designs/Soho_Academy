jest.mock("../src/config/db.js", () => ({
  query: jest.fn(),
}));

jest.mock("../src/services/r2.service.js", () => ({
  deleteFilesFromR2: jest.fn(),
  uploadFilesToR2: jest.fn(),
}));

let pool;
let registerUser;

describe("auth.service initial password requirements", () => {
  beforeEach(() => {
    jest.resetModules();
    pool = require("../src/config/db.js");
    ({ registerUser } = require("../src/services/auth.service.js"));
    pool.query.mockReset();
    pool.query
      .mockResolvedValueOnce([[], []])
      .mockResolvedValueOnce([[], []])
      .mockResolvedValueOnce([[{ COLUMN_NAME: "email" }], []])
      .mockResolvedValueOnce([[
        { COLUMN_NAME: "numberPlate", IS_NULLABLE: "YES" },
      ], []])
      .mockResolvedValueOnce([[
        { COLUMN_NAME: "profilePhotoUrl" },
        { COLUMN_NAME: "profilePhotoKey" },
      ], []])
      .mockResolvedValueOnce([[{ COLUMN_NAME: "mustChangePassword" }], []])
      .mockResolvedValueOnce([[
        {
          COLUMN_TYPE:
            "enum('Parent','Driver','Bus Assistant','Transport Manager','Fuel Manager','School Admin')",
        },
      ], []])
      .mockResolvedValueOnce([[], []]);
  });

  test.each([
    ["Driver", true],
    ["Bus Assistant", true],
  ])(
    "marks a staff-created %s account to change its temporary password",
    async (role, mustChangePassword) => {
      pool.query
        .mockResolvedValueOnce([[], []])
        .mockResolvedValueOnce([[{ plate_number: "KBZ 087G" }], []])
        .mockResolvedValueOnce([{ affectedRows: 1 }, []]);

      await registerUser({
        email: `${role.toLowerCase().replace(" ", ".")}@example.com`,
        firstName: "Test",
        lastName: "Staff",
        phoneNumber: "0712345678",
        numberPlate: "KBZ 087G",
        role,
        password: "temporary-password",
        mustChangePassword,
      });

      expect(pool.query.mock.calls[0][0]).toContain("status ENUM");
      expect(pool.query.mock.calls[0][0]).toContain("mustChangePassword");
      const insertCall = pool.query.mock.calls.find(([sql]) =>
        sql.includes("INSERT INTO users")
      );
      expect(insertCall[0]).toContain("mustChangePassword");
      expect(insertCall[1][7]).toBe(true);
    }
  );

  test("does not force a password change for self-registered staff", async () => {
    pool.query
      .mockResolvedValueOnce([[], []])
      .mockResolvedValueOnce([[{ plate_number: "KBZ 087G" }], []])
      .mockResolvedValueOnce([{ affectedRows: 1 }, []]);

    await registerUser({
      email: "self.registered@example.com",
      firstName: "Self",
      lastName: "Registered",
      phoneNumber: "0712345678",
      numberPlate: "KBZ 087G",
      role: "Driver",
      password: "self-created-password",
      mustChangePassword: false,
    });

    const insertCall = pool.query.mock.calls.find(([sql]) =>
      sql.includes("INSERT INTO users")
    );
    expect(insertCall[1][7]).toBe(false);
  });
});
