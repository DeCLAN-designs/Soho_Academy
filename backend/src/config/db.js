
const mysql = require("mysql2/promise");
const fs = require("fs");

// Parse DATABASE_URL when provided.
// Individual environment variables remain supported as a fallback.
const parseDatabaseUrl = (url) => {
  if (!url || typeof url !== "string") {
    return null;
  }

  try {
    const normalizedUrl = url.replace(/^jdbc:mysql:/i, "mysql:");
    const parsed = new URL(normalizedUrl);

    const database = decodeURIComponent(
      parsed.pathname.replace(/^\/+/, "")
    );

    if (!parsed.hostname || !database) {
      return null;
    }

    return {
      host: parsed.hostname,
      port: parsed.port ? Number(parsed.port) : 4000,
      user: decodeURIComponent(parsed.username || ""),
      password: decodeURIComponent(parsed.password || ""),
      database,
      ssl:
        parsed.searchParams.get("ssl") === "true" ||
        parsed.searchParams.get("ssl") === "1" ||
        parsed.searchParams.get("sslMode") === "VERIFY_IDENTITY",
    };
  } catch (error) {
    console.error("Invalid DATABASE_URL:", error.message);
    return null;
  }
};

// 1. Read database configuration
const fromUrl = parseDatabaseUrl(process.env.DATABASE_URL);

// 2. Resolve connection credentials
const host = fromUrl?.host || process.env.DB_HOST;

const user =
  fromUrl?.user ||
  process.env.DB_USERNAME ||
  process.env.DB_USER;

const password =
  fromUrl?.password ||
  process.env.DB_PASSWORD;

const database =
  process.env.DB_DATABASE ||
  process.env.DB_NAME ||
  fromUrl?.database;

const port =
  fromUrl?.port ||
  (process.env.DB_PORT
    ? Number(process.env.DB_PORT)
    : 4000);

// 3. Determine whether SSL is enabled
const useSsl =
  fromUrl?.ssl ||
  process.env.DB_SSL === "true" ||
  process.env.DB_SSL === "1";

// 4. Configure SSL certificate verification
let ssl;

if (useSsl) {
  const sslOptions = {
    minVersion: "TLSv1.2",
    rejectUnauthorized:
      process.env.DB_SSL_REJECT_UNAUTHORIZED !== "false",
  };

  // Optional CA certificate supplied by the hosting environment.
  const caPath = process.env.DB_SSL_CA;

  if (caPath) {
    try {
      sslOptions.ca = fs.readFileSync(caPath);
    } catch (error) {
      console.error("Unable to load database CA certificate:", error.message);
      throw error;
    }
  }

  ssl = sslOptions;
}

// 5. Validate configuration
if (!host || !user || !database || !password) {
  throw new Error(
    "Incomplete database configuration. Check DATABASE_URL or DB_HOST, DB_PORT, DB_USERNAME, DB_PASSWORD and DB_DATABASE."
  );
}

// 6. Create MySQL/TiDB connection pool
const dbTimezone = process.env.DB_TIMEZONE || "+03:00";

const pool = mysql.createPool({
  host,
  port,
  user,
  password,
  database,

  timezone: dbTimezone,

  waitForConnections: true,
  connectionLimit: Number(process.env.DB_CONNECTION_LIMIT || 5),
  queueLimit: 0,

  connectTimeout: Number(
    process.env.DB_CONNECT_TIMEOUT || 15000
  ),

  enableKeepAlive: true,
  keepAliveInitialDelay: 10000,

  ssl,
});

// mysql2's timezone option controls Date conversion in Node, but it does not
// set MySQL's session timezone. Set both so CURRENT_TIMESTAMP values are
// returned and parsed in the same timezone.
pool.on("connection", (connection) => {
  connection.query("SET time_zone = ?", [dbTimezone], (error) => {
    if (error) {
      console.error("Unable to set database session timezone:", error.message);
    }
  });
});

// 7. Export connection pool
module.exports = pool;
