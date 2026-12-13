const bcrypt = require("bcrypt");
const fs = require("fs");
const path = require("path");
const pool = require("../config/db.js");
const { deleteFilesFromR2, uploadFilesToR2 } = require("./r2.service.js");
const {
  createAccessToken,
  createRefreshToken,
  verifyRefreshToken,
} = require("../utils/token.js");

const SALT_ROUNDS = 10;
const ALLOWED_ROLES = Object.freeze([
  "Parent",
  "Driver",
  "Bus Assistant",
  "Transport Manager",
  "Fuel Manager",
  "School Admin",
]);
const ROLES_REQUIRING_NUMBER_PLATE = new Set(["Driver", "Bus Assistant"]);
const USERS_ROLE_ENUM_SQL = ALLOWED_ROLES.map((role) =>
  `'${role.replace(/'/g, "''")}'`
).join(", ");
const SCHEMA_PATH = path.join(__dirname, "../migration/mainschema.sql");
const rawSchemaSql = fs.readFileSync(SCHEMA_PATH, "utf8");

let ensureUsersTablePromise;

const escapeIdentifier = (identifier) =>
  `\`${String(identifier).replace(/`/g, "``")}\``;

const extractCreateTableSql = (tableName) => {
  const createTableRegex = new RegExp(
    `CREATE\\s+TABLE\\s+(?:IF\\s+NOT\\s+EXISTS\\s+)?${tableName}\\s*\\([\\s\\S]*?\\)\\s*(?:COMMENT\\s*=\\s*'[^']*')?\\s*;`,
    "i"
  );
  const match = rawSchemaSql.match(createTableRegex);

  if (!match) {
    return null;
  }

  return match[0].replace(
    new RegExp(
      `^CREATE\\s+TABLE\\s+(?:IF\\s+NOT\\s+EXISTS\\s+)?${tableName}`,
      "i"
    ),
    `CREATE TABLE IF NOT EXISTS ${tableName}`
  );
};

const usersTableSql =
  extractCreateTableSql("users") ||
  `
    CREATE TABLE IF NOT EXISTS users (
      id INT AUTO_INCREMENT PRIMARY KEY,
      firstName VARCHAR(255) NOT NULL,
      lastName VARCHAR(255) NOT NULL,
      email VARCHAR(255) NOT NULL UNIQUE,
      phoneNumber VARCHAR(20) NOT NULL UNIQUE,
      numberPlate VARCHAR(20),
      profilePhotoUrl VARCHAR(500) NULL,
      profilePhotoKey VARCHAR(255) NULL,
      password VARCHAR(255) NOT NULL,
      mustChangePassword BOOLEAN NOT NULL DEFAULT FALSE,
      role ENUM(${USERS_ROLE_ENUM_SQL}) NOT NULL,
      createdAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updatedAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    )
  `;

const numberPlatesTableSql =
  extractCreateTableSql("number_plates") ||
  `
    CREATE TABLE IF NOT EXISTS number_plates (
      id INT AUTO_INCREMENT PRIMARY KEY,
      plate_number VARCHAR(20) NOT NULL,
      status ENUM('active', 'inactive') DEFAULT 'active',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      CONSTRAINT uq_plate_number UNIQUE (plate_number)
    )
  `;

const ensureEmailColumn = async () => {
  const [rows] = await pool.query(
    `
      SELECT COLUMN_NAME
      FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE()
        AND TABLE_NAME = 'users'
        AND COLUMN_NAME = 'email'
      LIMIT 1
    `
  );

  if (rows.length === 0) {
    await pool.query(
      "ALTER TABLE users ADD COLUMN email VARCHAR(255) UNIQUE AFTER lastName"
    );
  }
};

const ensureNumberPlateColumn = async () => {
  const [rows] = await pool.query(
    `
      SELECT COLUMN_NAME, IS_NULLABLE
      FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE()
        AND TABLE_NAME = 'users'
        AND COLUMN_NAME = 'numberPlate'
      LIMIT 1
    `
  );

  if (rows.length === 0) {
    await pool.query(
      "ALTER TABLE users ADD COLUMN numberPlate VARCHAR(20) NULL AFTER phoneNumber"
    );

    return;
  }

  if (rows[0].IS_NULLABLE !== "YES") {
    await pool.query(
      "ALTER TABLE users MODIFY COLUMN numberPlate VARCHAR(20) NULL"
    );
  }
};

const ensureProfilePhotoColumns = async () => {
  const [rows] = await pool.query(
    `
      SELECT COLUMN_NAME
      FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE()
        AND TABLE_NAME = 'users'
        AND COLUMN_NAME IN ('profilePhotoUrl', 'profilePhotoKey')
    `
  );

  const existingColumns = new Set(rows.map((row) => row.COLUMN_NAME));

  if (!existingColumns.has("profilePhotoUrl")) {
    await pool.query(
      "ALTER TABLE users ADD COLUMN profilePhotoUrl VARCHAR(500) NULL AFTER numberPlate"
    );
  }

  if (!existingColumns.has("profilePhotoKey")) {
    await pool.query(
      "ALTER TABLE users ADD COLUMN profilePhotoKey VARCHAR(255) NULL AFTER profilePhotoUrl"
    );
  }
};

const ensureMustChangePasswordColumn = async () => {
  const [rows] = await pool.query(
    `
      SELECT COLUMN_NAME
      FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE()
        AND TABLE_NAME = 'users'
        AND COLUMN_NAME = 'mustChangePassword'
      LIMIT 1
    `
  );

  if (rows.length === 0) {
    await pool.query(
      "ALTER TABLE users ADD COLUMN mustChangePassword BOOLEAN NOT NULL DEFAULT FALSE AFTER password"
    );
  }
};

const dropUniqueIndexOnNumberPlate = async () => {
  const [indexes] = await pool.query(
    `
      SHOW INDEX FROM users
      WHERE Column_name = 'numberPlate'
        AND Non_unique = 0
        AND Key_name <> 'PRIMARY'
    `
  );

  for (const index of indexes) {
    await pool.query(
      `ALTER TABLE users DROP INDEX ${escapeIdentifier(index.Key_name)}`
    );
  }
};

const ensureUsersRoleEnum = async () => {
  const [rows] = await pool.query(
    `
      SELECT COLUMN_TYPE
      FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE()
        AND TABLE_NAME = 'users'
        AND COLUMN_NAME = 'role'
      LIMIT 1
    `
  );

  if (rows.length === 0) {
    return;
  }

  const columnType = String(rows[0].COLUMN_TYPE || "").toLowerCase();
  const isMissingRole = ALLOWED_ROLES.some(
    (role) => !columnType.includes(`'${role.toLowerCase()}'`)
  );

  if (!isMissingRole) {
    return;
  }

  await pool.query(
    `ALTER TABLE users MODIFY COLUMN role ENUM(${USERS_ROLE_ENUM_SQL}) NOT NULL`
  );
};

const ensureUsersTable = () => {
  if (!ensureUsersTablePromise) {
    ensureUsersTablePromise = (async () => {
      await pool.query(usersTableSql);
      await pool.query(numberPlatesTableSql);
      await ensureEmailColumn();
      await ensureNumberPlateColumn();
      await ensureProfilePhotoColumns();
      await ensureMustChangePasswordColumn();
      await ensureUsersRoleEnum();
      await dropUniqueIndexOnNumberPlate();
    })();
  }

  return ensureUsersTablePromise;
};

const normalizeRegisterPayload = (payload) => ({
  email: String(payload.email || "")
    .trim()
    .toLowerCase(),
  firstName: String(payload.firstName || "").trim(),
  lastName: String(payload.lastName || "").trim(),
  phoneNumber: String(payload.phoneNumber || "").trim(),
  numberPlate: String(payload.numberPlate || "").trim().toUpperCase(),
  role: String(payload.role || "").trim(),
  password: String(payload.password || ""),
});

const normalizeProfileUpdatePayload = (payload) => ({
  firstName:
    typeof payload.firstName === "string" ? payload.firstName.trim() : null,
  lastName:
    typeof payload.lastName === "string" ? payload.lastName.trim() : null,
  currentPassword: String(payload.currentPassword || ""),
  newPassword: String(payload.newPassword || ""),
});

const mapAuthenticatedUserRow = (user) => ({
  id: user.id,
  email: user.email,
  firstName: user.firstName,
  lastName: user.lastName,
  phoneNumber: user.phoneNumber,
  role: user.role,
  numberPlate: user.numberPlate || null,
  profilePhotoUrl: user.profilePhotoUrl || null,
  mustChangePassword: Boolean(user.mustChangePassword),
});

const registerUser = async (payload) => {
  await ensureUsersTable();

  const normalized = normalizeRegisterPayload(payload);
  const [existingUsers] = await pool.query(
    "SELECT id FROM users WHERE email = ? OR phoneNumber = ? LIMIT 1",
    [normalized.email, normalized.phoneNumber]
  );

  if (existingUsers.length > 0) {
    const duplicateError = new Error("User already exists.");
    duplicateError.code = "DUPLICATE_USER";
    throw duplicateError;
  }

  const needsNumberPlate = ROLES_REQUIRING_NUMBER_PLATE.has(normalized.role);
  const requireInitialPasswordChange =
    needsNumberPlate && payload.mustChangePassword === true;

  if (needsNumberPlate && !normalized.numberPlate) {
    const numberPlateRequiredError = new Error("Number plate is required.");
    numberPlateRequiredError.code = "NUMBER_PLATE_REQUIRED";
    throw numberPlateRequiredError;
  }

  if (!ALLOWED_ROLES.includes(normalized.role)) {
    const invalidRoleError = new Error("Invalid role selected.");
    invalidRoleError.code = "INVALID_ROLE";
    throw invalidRoleError;
  }

  if (needsNumberPlate) {
    const [registeredPlates] = await pool.query(
      `
        SELECT plate_number
        FROM number_plates
        WHERE plate_number = ?
          AND status = 'active'
        LIMIT 1
      `,
      [normalized.numberPlate]
    );

    if (registeredPlates.length === 0) {
      const notFoundError = new Error("Selected number plate is not available.");
      notFoundError.code = "NUMBER_PLATE_NOT_FOUND";
      throw notFoundError;
    }

    const [assignedUsers] = await pool.query(
      `
        SELECT id
        FROM users
        WHERE numberPlate = ?
          AND role = ?
        LIMIT 1
      `,
      [normalized.numberPlate, normalized.role]
    );

    if (assignedUsers.length > 0) {
      const assignedPlateError = new Error(
        "Selected vehicle already has a staff member with this role."
      );
      assignedPlateError.code = "NUMBER_PLATE_ALREADY_ASSIGNED";
      throw assignedPlateError;
    }
  }

  const passwordHash = await bcrypt.hash(normalized.password, SALT_ROUNDS);

  await pool.query(
    `
      INSERT INTO users (
        email,
        firstName,
        lastName,
        phoneNumber,
        numberPlate,
        role,
        password,
        mustChangePassword
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `,
    [
      normalized.email,
      normalized.firstName,
      normalized.lastName,
      normalized.phoneNumber,
      needsNumberPlate ? normalized.numberPlate : null,
      normalized.role,
      passwordHash,
      requireInitialPasswordChange,
    ]
  );

  return {
    email: normalized.email,
    role: normalized.role,
  };
};

const listNumberPlates = async ({ role } = {}) => {
  await ensureUsersTable();

  if (role && !ROLES_REQUIRING_NUMBER_PLATE.has(role)) {
    const invalidRoleError = new Error("Invalid staff role for vehicle selection.");
    invalidRoleError.code = "INVALID_STAFF_ROLE";
    throw invalidRoleError;
  }

  const [rows] = await pool.query(
    role
      ? `
          SELECT np.plate_number
          FROM number_plates np
          WHERE np.status = 'active'
            AND NOT EXISTS (
              SELECT 1
              FROM users u
              WHERE u.numberPlate = np.plate_number
                AND u.role = ?
            )
          ORDER BY np.plate_number ASC
        `
      : `
          SELECT plate_number
          FROM number_plates
          WHERE status = 'active'
          ORDER BY plate_number ASC
        `,
    role ? [role] : []
  );

  return rows.map((row) => row.plate_number);
};

const authenticateLogin = async ({ email, password }) => {
  await ensureUsersTable();

  const normalizedEmail = String(email || "").trim().toLowerCase();
  const normalizedPassword = String(password || "");

  const [users] = await pool.query(
    `
      SELECT
        id,
        email,
        firstName,
        lastName,
        phoneNumber,
        role,
        numberPlate,
        profilePhotoUrl,
        password,
        mustChangePassword
      FROM users
      WHERE email = ?
      LIMIT 1
    `,
    [normalizedEmail]
  );

  if (users.length === 0) {
    return {
      user: null,
      userId: null,
      failureReason: "unknown_user",
    };
  }

  const user = users[0];
  const isValidPassword = await bcrypt.compare(
    normalizedPassword,
    user.password
  );

  if (!isValidPassword) {
    return {
      user: null,
      userId: user.id,
      failureReason: "bad_password",
    };
  }

  const tokenPayload = {
    sub: String(user.id),
    email: user.email,
    firstName: user.firstName,
    lastName: user.lastName,
    role: user.role,
    numberPlate: user.numberPlate || null,
    mustChangePassword: Boolean(user.mustChangePassword),
  };

  return {
    user: {
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      phoneNumber: user.phoneNumber,
      role: user.role,
      numberPlate: user.numberPlate || null,
      profilePhotoUrl: user.profilePhotoUrl || null,
      mustChangePassword: Boolean(user.mustChangePassword),
      accessToken: createAccessToken(tokenPayload),
      refreshToken: createRefreshToken(tokenPayload),
    },
    userId: user.id,
    failureReason: null,
  };
};

const loginUser = async (credentials) => {
  const result = await authenticateLogin(credentials);
  return result.user;
};

const refreshSession = async (refreshToken) => {
  await ensureUsersTable();

  const payload = verifyRefreshToken(refreshToken);
  const emailFromToken =
    payload && payload.email ? String(payload.email).trim().toLowerCase() : "";

  if (!emailFromToken) {
    return null;
  }

  const [users] = await pool.query(
    `
      SELECT
        id,
        email,
        firstName,
        lastName,
        phoneNumber,
        role,
        numberPlate,
        profilePhotoUrl,
        mustChangePassword
      FROM users
      WHERE email = ?
      LIMIT 1
    `,
    [emailFromToken]
  );

  if (users.length === 0) {
    return null;
  }

  const user = users[0];
  const newPayload = {
    sub: String(user.id),
    email: user.email,
    firstName: user.firstName,
    lastName: user.lastName,
    role: user.role,
    numberPlate: user.numberPlate || null,
    mustChangePassword: Boolean(user.mustChangePassword),
  };

  return {
    email: user.email,
    firstName: user.firstName,
    lastName: user.lastName,
    phoneNumber: user.phoneNumber,
    role: user.role,
    numberPlate: user.numberPlate || null,
    profilePhotoUrl: user.profilePhotoUrl || null,
    mustChangePassword: Boolean(user.mustChangePassword),
    accessToken: createAccessToken(newPayload),
    refreshToken: createRefreshToken(newPayload),
  };
};

const getAuthenticatedUserById = async (userId) => {
  await ensureUsersTable();

  const normalizedUserId = Number(userId);

  if (!Number.isInteger(normalizedUserId) || normalizedUserId <= 0) {
    return null;
  }

  const [rows] = await pool.query(
    `
      SELECT
        id,
        email,
        firstName,
        lastName,
        phoneNumber,
        role,
        numberPlate,
        profilePhotoUrl,
        mustChangePassword
      FROM users
      WHERE id = ?
      LIMIT 1
    `,
    [normalizedUserId]
  );

  if (rows.length === 0) {
    return null;
  }

  const user = rows[0];

  return mapAuthenticatedUserRow(user);
};

const changeFirstLoginPassword = async ({ userId, newPassword }) => {
  await ensureUsersTable();

  const normalizedUserId = Number(userId);
  if (!Number.isInteger(normalizedUserId) || normalizedUserId <= 0) {
    return null;
  }

  const [users] = await pool.query(
    `
      SELECT
        id,
        email,
        firstName,
        lastName,
        phoneNumber,
        role,
        numberPlate,
        profilePhotoUrl,
        mustChangePassword
      FROM users
      WHERE id = ?
      LIMIT 1
    `,
    [normalizedUserId]
  );

  if (users.length === 0) {
    return null;
  }

  const user = users[0];
  if (!Boolean(user.mustChangePassword)) {
    const error = new Error("A first-login password change is not required.");
    error.code = "FIRST_LOGIN_PASSWORD_CHANGE_NOT_REQUIRED";
    throw error;
  }

  const passwordHash = await bcrypt.hash(String(newPassword || ""), SALT_ROUNDS);
  const [result] = await pool.query(
    `
      UPDATE users
      SET password = ?, mustChangePassword = FALSE
      WHERE id = ? AND mustChangePassword = TRUE
    `,
    [passwordHash, normalizedUserId]
  );

  if (result.affectedRows === 0) {
    const error = new Error("A first-login password change is not required.");
    error.code = "FIRST_LOGIN_PASSWORD_CHANGE_NOT_REQUIRED";
    throw error;
  }

  const tokenPayload = {
    sub: String(user.id),
    email: user.email,
    firstName: user.firstName,
    lastName: user.lastName,
    role: user.role,
    numberPlate: user.numberPlate || null,
    mustChangePassword: false,
  };

  return {
    email: user.email,
    firstName: user.firstName,
    lastName: user.lastName,
    phoneNumber: user.phoneNumber,
    role: user.role,
    numberPlate: user.numberPlate || null,
    profilePhotoUrl: user.profilePhotoUrl || null,
    mustChangePassword: false,
    accessToken: createAccessToken(tokenPayload),
    refreshToken: createRefreshToken(tokenPayload),
  };
};

const updateAuthenticatedUserProfile = async ({
  userId,
  payload,
  profilePhotoFile,
}) => {
  await ensureUsersTable();

  const normalizedUserId = Number(userId);

  if (!Number.isInteger(normalizedUserId) || normalizedUserId <= 0) {
    return null;
  }

  const normalized = normalizeProfileUpdatePayload(payload || {});
  const [rows] = await pool.query(
    `
      SELECT
        id,
        email,
        firstName,
        lastName,
        phoneNumber,
        role,
        numberPlate,
        profilePhotoUrl,
        profilePhotoKey,
        password,
        mustChangePassword
      FROM users
      WHERE id = ?
      LIMIT 1
    `,
    [normalizedUserId]
  );

  if (rows.length === 0) {
    return null;
  }

  const user = rows[0];
  const nextFirstName = normalized.firstName ?? user.firstName;
  const nextLastName = normalized.lastName ?? user.lastName;
  const isPasswordChangeRequested =
    Boolean(normalized.currentPassword) || Boolean(normalized.newPassword);

  let nextPasswordHash = user.password;

  if (isPasswordChangeRequested) {
    const isCurrentPasswordValid = await bcrypt.compare(
      normalized.currentPassword,
      user.password
    );

    if (!isCurrentPasswordValid) {
      const invalidPasswordError = new Error("The current password is incorrect.");
      invalidPasswordError.code = "INVALID_CURRENT_PASSWORD";
      throw invalidPasswordError;
    }

    nextPasswordHash = await bcrypt.hash(normalized.newPassword, SALT_ROUNDS);
  }

  let nextProfilePhotoUrl = user.profilePhotoUrl || null;
  let nextProfilePhotoKey = user.profilePhotoKey || null;
  let uploadedPhoto = null;

  if (profilePhotoFile) {
    const uploadedFiles = await uploadFilesToR2({
      files: [profilePhotoFile],
      userId: normalizedUserId,
      folder: "profile-photos",
    });

    uploadedPhoto = uploadedFiles[0] || null;

    if (uploadedPhoto) {
      nextProfilePhotoUrl = uploadedPhoto.fileUrl;
      nextProfilePhotoKey = uploadedPhoto.fileKey;
    }
  }

  try {
    await pool.query(
      `
        UPDATE users
        SET
          firstName = ?,
          lastName = ?,
          password = ?,
          profilePhotoUrl = ?,
          profilePhotoKey = ?
        WHERE id = ?
      `,
      [
        nextFirstName,
        nextLastName,
        nextPasswordHash,
        nextProfilePhotoUrl,
        nextProfilePhotoKey,
        normalizedUserId,
      ]
    );
  } catch (error) {
    if (uploadedPhoto?.fileKey) {
      await deleteFilesFromR2([uploadedPhoto.fileKey]);
    }

    throw error;
  }

  if (uploadedPhoto?.fileKey && user.profilePhotoKey) {
    await deleteFilesFromR2([user.profilePhotoKey]);
  }

  return {
    id: user.id,
    email: user.email,
    firstName: nextFirstName,
    lastName: nextLastName,
    phoneNumber: user.phoneNumber,
    role: user.role,
    numberPlate: user.numberPlate || null,
    profilePhotoUrl: nextProfilePhotoUrl,
    mustChangePassword: Boolean(user.mustChangePassword),
  };
};

module.exports = {
  registerUser,
  loginUser,
  authenticateLogin,
  refreshSession,
  getAuthenticatedUserById,
  changeFirstLoginPassword,
  updateAuthenticatedUserProfile,
  listNumberPlates,
  ensureUsersTable,
};
