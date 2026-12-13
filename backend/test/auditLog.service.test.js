let pool;
let ensureUsersTable;
let redact;
let writeAudit;

describe("audit log service", () => {
  beforeEach(() => {
    jest.resetModules();
    jest.doMock("../src/config/db.js", () => ({
      query: jest.fn().mockResolvedValue([[], []]),
    }));
    jest.doMock("../src/services/auth.service.js", () => ({
      ensureUsersTable: jest.fn().mockResolvedValue(undefined),
    }));

    pool = require("../src/config/db.js");
    ({ ensureUsersTable } = require("../src/services/auth.service.js"));
    ({ redact, writeAudit } = require("../src/services/auditLog.service.js"));
  });

  test("redacts nested passwords, tokens, authorization, and payment secrets", () => {
    const result = redact({
      email: "driver@example.com",
      password: "password-secret",
      nested: {
        access_token: "access-secret",
        refreshToken: "refresh-secret",
        Authorization: "Bearer header-secret",
        card_number: "4111111111111111",
        cvv: "123",
      },
    });

    expect(result).toEqual({
      email: "driver@example.com",
      password: "[REDACTED]",
      nested: {
        access_token: "[REDACTED]",
        refreshToken: "[REDACTED]",
        Authorization: "[REDACTED]",
        card_number: "[REDACTED]",
        cvv: "[REDACTED]",
      },
    });
  });

  test("truncates the redacted request body to the configured size cap", () => {
    const auditConfig = require("../src/config/audit.config.js");
    const result = redact({ details: "x".repeat(10000) });

    expect(result._truncated).toBe(true);
    expect(Buffer.byteLength(JSON.stringify(result), "utf8"))
      .toBeLessThanOrEqual(auditConfig.maxRequestBodyBytes);
  });

  test("creates the schema-backed table and inserts the redacted audit row", async () => {
    const requestBody = {
      email: "driver@example.com",
      password: "password-secret",
      token: "token-secret",
    };

    await writeAudit({
      userId: 23,
      method: "POST",
      path: "/api/auth/login",
      routeName: "POST /api/auth/login",
      statusCode: 401,
      success: false,
      ipAddress: "192.0.2.10",
      userAgent: "Audit service test",
      requestBody,
      resourceId: null,
    });

    expect(ensureUsersTable).toHaveBeenCalledTimes(1);
    expect(pool.query).toHaveBeenCalledTimes(2);
    expect(pool.query.mock.calls[0][0]).toContain("CREATE TABLE IF NOT EXISTS audit_log");
    expect(pool.query.mock.calls[1][0]).toContain("INSERT INTO audit_log");
    const params = pool.query.mock.calls[1][1];
    expect(params.slice(0, 8)).toEqual([
      23,
      "POST",
      "/api/auth/login",
      "POST /api/auth/login",
      401,
      false,
      "192.0.2.10",
      "Audit service test",
    ]);
    expect(JSON.parse(params[8])).toEqual({
      email: "driver@example.com",
      password: "[REDACTED]",
      token: "[REDACTED]",
    });
    expect(JSON.stringify(params)).not.toContain("password-secret");
    expect(JSON.stringify(params)).not.toContain("token-secret");
  });
});
