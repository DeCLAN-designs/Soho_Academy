jest.mock("../src/services/auditLog.service.js", () => ({
  redact: jest.fn((body) => body),
  writeAudit: jest.fn().mockResolvedValue(undefined),
}));

const { auditLogMiddleware } = require("../src/middlewares/auditLog.middleware.js");
const { writeAudit } = require("../src/services/auditLog.service.js");

const makeRequest = (method, path = "/api/items/42", body = {}) => ({
  method,
  path,
  body,
  params: { id: "42" },
  baseUrl: "/api/items",
  route: { path: "/:id" },
  ip: "192.0.2.10",
  headers: { "user-agent": "Audit middleware test" },
  get: (name) => name === "user-agent" ? "Audit middleware test" : undefined,
  socket: { remoteAddress: "192.0.2.11" },
});

const makeResponse = (statusCode = 201) => {
  const { EventEmitter } = require("events");
  const response = new EventEmitter();
  response.statusCode = statusCode;
  return response;
};

const finishRequest = async (req, res) => {
  res.emit("finish");
  await new Promise((resolve) => setImmediate(resolve));
};

describe("global audit middleware", () => {
  beforeEach(() => {
    writeAudit.mockReset().mockResolvedValue(undefined);
  });

  test.each(["POST", "PUT", "PATCH", "DELETE"])(
    "logs a %s request with route and authenticated user",
    async (method) => {
      const req = makeRequest(method);
      const res = makeResponse(204);
      const next = jest.fn();

      auditLogMiddleware(req, res, next);
      req.user = { sub: "15" };
      await finishRequest(req, res);

      expect(next).toHaveBeenCalledTimes(1);
      expect(writeAudit).toHaveBeenCalledTimes(1);
      expect(writeAudit).toHaveBeenCalledWith(expect.objectContaining({
        method,
        path: "/api/items/42",
        routeName: `${method} /api/items/:id`,
        resourceId: "42",
        statusCode: 204,
        success: true,
        userId: 15,
        ipAddress: "192.0.2.10",
        userAgent: "Audit middleware test",
      }));
    }
  );

  test("does not log GET requests", () => {
    const req = makeRequest("GET");
    const res = makeResponse();

    auditLogMiddleware(req, res, jest.fn());
    res.emit("finish");

    expect(writeAudit).not.toHaveBeenCalled();
  });

  test("logs failed responses with success false and their real status code", async () => {
    const req = makeRequest("PATCH");
    const res = makeResponse(500);

    auditLogMiddleware(req, res, jest.fn());
    await finishRequest(req, res);

    expect(writeAudit).toHaveBeenCalledWith(expect.objectContaining({
      statusCode: 500,
      success: false,
    }));
  });

  test("logs unauthenticated login attempts with a null user id", async () => {
    const req = makeRequest("POST", "/api/auth/login", { email: "driver@example.com" });
    const res = makeResponse(401);

    auditLogMiddleware(req, res, jest.fn());
    await finishRequest(req, res);

    expect(writeAudit).toHaveBeenCalledWith(expect.objectContaining({
      userId: null,
      method: "POST",
      path: "/api/auth/login",
      statusCode: 401,
      success: false,
    }));
  });

  test("skips excluded health paths", () => {
    const req = makeRequest("POST", "/health");
    const res = makeResponse();

    auditLogMiddleware(req, res, jest.fn());
    res.emit("finish");

    expect(writeAudit).not.toHaveBeenCalled();
  });

  test("does not change request handling when the audit write fails", async () => {
    const warning = jest.spyOn(console, "warn").mockImplementation(() => {});
    writeAudit.mockRejectedValueOnce(new Error("audit database unavailable"));
    const req = makeRequest("POST");
    const res = makeResponse(201);
    const next = jest.fn();

    auditLogMiddleware(req, res, next);
    await finishRequest(req, res);

    expect(next).toHaveBeenCalledTimes(1);
    expect(res.statusCode).toBe(201);
    expect(warning).toHaveBeenCalledWith(
      "Request audit write failed:",
      expect.any(Error)
    );
    warning.mockRestore();
  });
});
