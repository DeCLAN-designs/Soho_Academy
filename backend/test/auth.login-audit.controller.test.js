jest.mock("../src/services/auth.service.js", () => ({
  authenticateLogin: jest.fn(),
  recordLoginAttempt: jest.fn(),
}));

const { authenticateLogin, recordLoginAttempt } = require("../src/services/auth.service.js");
const { login } = require("../src/controllers/auth.controller.js");

const makeRequest = (body) => ({
  body,
  ip: "192.0.2.10",
  headers: { "user-agent": "Audit test client" },
  get: (name) => name === "user-agent" ? "Audit test client" : undefined,
  socket: { remoteAddress: "192.0.2.11" },
});

const makeResponse = () => {
  const res = {
    statusCode: 200,
    status: jest.fn(function setStatus(statusCode) {
      this.statusCode = statusCode;
      return this;
    }),
    json: jest.fn(function json(body) {
      this.body = body;
      return this;
    }),
    cookie: jest.fn(),
  };
  return res;
};

describe("login audit controller", () => {
  beforeEach(() => {
    authenticateLogin.mockReset();
    recordLoginAttempt.mockReset().mockResolvedValue(undefined);
  });

  test("records successful login with user id, IP, and user agent", async () => {
    const user = {
      email: "driver@example.com",
      firstName: "Test",
      lastName: "Driver",
      phoneNumber: "0712345678",
      role: "Driver",
      accessToken: "access-secret",
      refreshToken: "refresh-secret",
    };
    authenticateLogin.mockResolvedValue({
      userId: 23,
      user,
      failureReason: null,
    });
    const req = makeRequest({ email: "driver@example.com", password: "password-secret" });
    const res = makeResponse();

    await login(req, res);

    expect(res.status).toHaveBeenCalledWith(200);
    expect(recordLoginAttempt).toHaveBeenCalledTimes(1);
    expect(recordLoginAttempt).toHaveBeenCalledWith({
      userId: 23,
      identifier: "driver@example.com",
      success: true,
      failureReason: null,
      ipAddress: "192.0.2.10",
      userAgent: "Audit test client",
    });
    expect(JSON.stringify(recordLoginAttempt.mock.calls[0])).not.toContain("password-secret");
    expect(JSON.stringify(recordLoginAttempt.mock.calls[0])).not.toContain("access-secret");
    expect(JSON.stringify(recordLoginAttempt.mock.calls[0])).not.toContain("refresh-secret");
  });

  test("records bad password against the matched user without changing generic response", async () => {
    authenticateLogin.mockResolvedValue({
      user: null,
      userId: 23,
      failureReason: "bad_password",
    });
    const req = makeRequest({ email: "driver@example.com", password: "wrong-password" });
    const res = makeResponse();

    await login(req, res);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.body.message).toBe("Invalid login credentials.");
    expect(recordLoginAttempt).toHaveBeenCalledTimes(1);
    expect(recordLoginAttempt).toHaveBeenCalledWith(expect.objectContaining({
      userId: 23,
      identifier: "driver@example.com",
      success: false,
      failureReason: "bad_password",
    }));
  });

  test("records unknown user with a null user id and the same generic response", async () => {
    authenticateLogin.mockResolvedValue({
      user: null,
      userId: null,
      failureReason: "unknown_user",
    });
    const req = makeRequest({ email: "missing@example.com", password: "password-secret" });
    const res = makeResponse();

    await login(req, res);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.body.message).toBe("Invalid login credentials.");
    expect(recordLoginAttempt).toHaveBeenCalledTimes(1);
    expect(recordLoginAttempt).toHaveBeenCalledWith(expect.objectContaining({
      userId: null,
      identifier: "missing@example.com",
      success: false,
      failureReason: "unknown_user",
    }));
  });
});
