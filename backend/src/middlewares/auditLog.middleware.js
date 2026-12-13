const auditConfig = require("../config/audit.config.js");
const { writeAudit } = require("../services/auditLog.service.js");

const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

const isExcludedPath = (requestPath) =>
  auditConfig.excludedPaths.includes(requestPath) ||
  auditConfig.excludedPathPrefixes.some((prefix) => requestPath.startsWith(prefix));

const getUserId = (user) => {
  const candidate = Number(user?.id ?? user?.sub);
  return Number.isSafeInteger(candidate) && candidate > 0 ? candidate : null;
};

const getResourceId = (params = {}) => {
  const idEntry = Object.entries(params).find(([key]) => /(^id$|id$)/i.test(key));
  return idEntry ? idEntry[1] : null;
};

const getRouteName = (req) => {
  const routePath = req.route?.path;
  if (!routePath) {
    return null;
  }

  const pathValue = Array.isArray(routePath) ? routePath.join("|") : routePath;
  return `${req.method} ${req.baseUrl || ""}${pathValue}`;
};

const auditLogMiddleware = (req, res, next) => {
  const method = String(req.method || "").toUpperCase();
  const requestPath = req.path || "/";

  if (!MUTATING_METHODS.has(method) || isExcludedPath(requestPath)) {
    return next();
  }

  // The finish event runs after route-level authentication and response handling.
  res.once("finish", () => {
    writeAudit({
      userId: getUserId(req.user),
      method,
      path: requestPath,
      routeName: getRouteName(req),
      statusCode: res.statusCode,
      success: res.statusCode < 400,
      ipAddress: req.ip || req.socket?.remoteAddress || null,
      userAgent: req.get?.("user-agent") || req.headers?.["user-agent"] || null,
      requestBody: req.body,
      resourceId: getResourceId(req.params),
    }).catch((error) => {
      console.warn("Request audit write failed:", error);
    });
  });

  return next();
};

module.exports = {
  auditLogMiddleware,
};
