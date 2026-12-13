const fs = require("fs");
const path = require("path");
const pool = require("../config/db.js");
const { ensureUsersTable } = require("./auth.service.js");

const schemaPath = path.join(__dirname, "../migration/mainschema.sql");
const schemaSql = fs.readFileSync(schemaPath, "utf8");
let ensureLoginAuditTablePromise;

const extractLoginAuditTableSql = () => {
  const match = schemaSql.match(
    /CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?login_audit_log\s*\([\s\S]*?\)\s*(?:COMMENT\s*=\s*'[^']*')?\s*;/i
  );

  if (!match) {
    throw new Error("login_audit_log table definition is missing from mainschema.sql.");
  }

  return match[0].replace(
    /^CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?login_audit_log/i,
    "CREATE TABLE IF NOT EXISTS login_audit_log"
  );
};

const ensureLoginAuditTable = () => {
  if (!ensureLoginAuditTablePromise) {
    ensureLoginAuditTablePromise = (async () => {
      await ensureUsersTable();
      await pool.query(extractLoginAuditTableSql());
    })().catch((error) => {
      ensureLoginAuditTablePromise = null;
      throw error;
    });
  }

  return ensureLoginAuditTablePromise;
};

const recordLoginAttempt = async ({
  userId = null,
  identifier = "",
  success = false,
  failureReason = null,
  ipAddress = null,
  userAgent = null,
}) => {
  await ensureLoginAuditTable();

  await pool.query(
    `
      INSERT INTO login_audit_log (
        user_id, identifier, success, failure_reason, ip_address, user_agent
      ) VALUES (?, ?, ?, ?, ?, ?)
    `,
    [
      userId,
      String(identifier ?? "").slice(0, 255),
      Boolean(success),
      failureReason ? String(failureReason).slice(0, 100) : null,
      ipAddress ? String(ipAddress).slice(0, 45) : null,
      userAgent ? String(userAgent).slice(0, 500) : null,
    ]
  );
};

module.exports = {
  recordLoginAttempt,
};
