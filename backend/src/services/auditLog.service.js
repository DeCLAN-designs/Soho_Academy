const fs = require("fs");
const path = require("path");
const pool = require("../config/db.js");
const auditConfig = require("../config/audit.config.js");
const { ensureUsersTable } = require("./auth.service.js");

const schemaPath = path.join(__dirname, "../migration/mainschema.sql");
const schemaSql = fs.readFileSync(schemaPath, "utf8");
const redactedKeys = new Set(
  auditConfig.redactedKeys.map((key) => key.toLowerCase().replace(/[^a-z0-9]/g, ""))
);
let ensureAuditLogTablePromise;

const normalizeKey = (key) =>
  String(key).toLowerCase().replace(/[^a-z0-9]/g, "");

const redactValues = (value) => {
  if (Array.isArray(value)) {
    return value.map(redactValues);
  }

  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([key, nestedValue]) => [
        key,
        redactedKeys.has(normalizeKey(key)) ? "[REDACTED]" : redactValues(nestedValue),
      ])
    );
  }

  return value;
};

const truncateSerializedBody = (serialized) => {
  const marker = { _truncated: true, preview: "" };
  let preview = serialized;

  while (preview && Buffer.byteLength(JSON.stringify({ ...marker, preview }), "utf8") >
    auditConfig.maxRequestBodyBytes) {
    preview = preview.slice(0, Math.floor(preview.length * 0.75));
  }

  return { ...marker, preview };
};

const redact = (body) => {
  if (body === undefined) {
    return null;
  }

  const redactedBody =
    typeof body === "string" ? "[REDACTED_NON_OBJECT_BODY]" : redactValues(body);
  const serialized = JSON.stringify(redactedBody);

  if (Buffer.byteLength(serialized, "utf8") <= auditConfig.maxRequestBodyBytes) {
    return redactedBody;
  }

  return truncateSerializedBody(serialized);
};

const getAuditLogTableSql = () => {
  const match = schemaSql.match(
    /CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?audit_log\s*\([\s\S]*?\)\s*(?:COMMENT\s*=\s*'[^']*')?\s*;/i
  );

  if (!match) {
    throw new Error("audit_log table definition is missing from mainschema.sql.");
  }

  return match[0].replace(
    /^CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?audit_log/i,
    "CREATE TABLE IF NOT EXISTS audit_log"
  );
};

const ensureAuditLogTable = () => {
  if (!ensureAuditLogTablePromise) {
    ensureAuditLogTablePromise = (async () => {
      await ensureUsersTable();
      await pool.query(getAuditLogTableSql());
    })().catch((error) => {
      ensureAuditLogTablePromise = null;
      throw error;
    });
  }

  return ensureAuditLogTablePromise;
};

const writeAudit = async ({
  userId = null,
  method,
  path: requestPath,
  routeName = null,
  statusCode,
  success,
  ipAddress = null,
  userAgent = null,
  requestBody = null,
  resourceId = null,
}) => {
  await ensureAuditLogTable();

  await pool.query(
    `
      INSERT INTO audit_log (
        user_id, method, path, route_name, status_code, success,
        ip_address, user_agent, request_body, resource_id
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `,
    [
      userId,
      method,
      String(requestPath || "").slice(0, 2048),
      routeName ? String(routeName).slice(0, 255) : null,
      statusCode,
      Boolean(success),
      ipAddress ? String(ipAddress).slice(0, 45) : null,
      userAgent ? String(userAgent).slice(0, 500) : null,
      requestBody === null ? null : JSON.stringify(redact(requestBody)),
      resourceId === null || resourceId === undefined
        ? null
        : String(resourceId).slice(0, 255),
    ]
  );
};

module.exports = {
  redact,
  writeAudit,
};
