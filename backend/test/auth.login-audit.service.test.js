jest.mock("../src/config/db.js", () => ({
  query: jest.fn().mockResolvedValue([[], []]),
}));

jest.mock("../src/services/r2.service.js", () => ({
  deleteFilesFromR2: jest.fn(),
  uploadFilesToR2: jest.fn(),
}));

let pool;
let recordLoginAttempt;
let ensureUsersTable;

describe("login audit storage", () => {
  beforeEach(() => {
    jest.resetModules();
    jest.doMock("../src/config/db.js", () => ({
      query: jest.fn().mockResolvedValue([[], []]),
    }));
    jest.doMock("../src/services/r2.service.js", () => ({
      deleteFilesFromR2: jest.fn(),
      uploadFilesToR2: jest.fn(),
    }));
    jest.doMock("../src/services/auth.service.js", () => ({
      ensureUsersTable: jest.fn().mockResolvedValue(undefined),
    }));

    pool = require("../src/config/db.js");
    ({ ensureUsersTable } = require("../src/services/auth.service.js"));
    ({ recordLoginAttempt } = require("../src/services/loginAudit.service.js"));
  });

  test("inserts only audit fields and never stores credentials or tokens", async () => {
    await recordLoginAttempt({
      userId: 23,
      identifier: "driver@example.com",
      success: true,
      failureReason: null,
      ipAddress: "192.0.2.10",
      userAgent: "Audit test client",
      password: "password-secret",
      accessToken: "access-secret",
      refreshToken: "refresh-secret",
    });

    expect(ensureUsersTable).toHaveBeenCalledTimes(1);
    expect(pool.query).toHaveBeenCalledTimes(2);
    expect(pool.query.mock.calls[0][0]).toContain("CREATE TABLE IF NOT EXISTS login_audit_log");
    expect(pool.query.mock.calls[1][0]).toContain("INSERT INTO login_audit_log");
    expect(pool.query.mock.calls[1][1]).toEqual([
      23,
      "driver@example.com",
      true,
      null,
      "192.0.2.10",
      "Audit test client",
    ]);

    const storedValues = JSON.stringify(pool.query.mock.calls[1][1]);
    expect(storedValues).not.toContain("password-secret");
    expect(storedValues).not.toContain("access-secret");
    expect(storedValues).not.toContain("refresh-secret");
  });
});
