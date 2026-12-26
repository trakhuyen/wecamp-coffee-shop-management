// Auth business logic: password check and JWT issue/verify
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import env from "../../config/env.js";
import pool from "../../config/db.js";
import ApiError from "../../utils/apiError.js";

// Compared against when the email does not exist, so a wrong email takes as long
// as a wrong password and response time does not reveal which emails are registered.
const DUMMY_HASH = bcrypt.hashSync("freshbrew-dummy-password", 10);

function jwtSecret() {
  const secret = env.jwtSecret;
  if (!secret) throw new Error("JWT_SECRET is not set");
  return secret;
}

export function toUser(row) {
  return { id: row.id, fullName: row.full_name, email: row.email, role: row.role };
}

export async function login({ email, password }) {
  const { rows } = await pool.query(
    `SELECT id, full_name, email, role, password_hash, is_active
       FROM users
      WHERE lower(email) = lower($1)`,
    [email],
  );
  const user = rows[0];

  const passwordOk = await bcrypt.compare(password, user?.password_hash ?? DUMMY_HASH);
  if (!user || !user.password_hash || !passwordOk) {
    throw new ApiError(401, "INVALID_CREDENTIALS", "Email or password is incorrect");
  }
  if (!user.is_active) throw new ApiError(403, "ACCOUNT_DISABLED", "This account is disabled");

  const token = jwt.sign({ role: user.role }, jwtSecret(), {
    subject: user.id,
    expiresIn: env.jwtExpiresIn,
  });
  return { token, user: toUser(user) };
}

/** Returns the token payload, or throws 401 UNAUTHORIZED. */
export function verifyToken(token) {
  const secret = jwtSecret(); // a missing secret is a server misconfiguration (500), not a bad token
  try {
    return jwt.verify(token, secret);
  } catch {
    throw new ApiError(401, "UNAUTHORIZED", "Invalid or expired token");
  }
}

export async function getCurrentUser(userId) {
  const { rows } = await pool.query(
    "SELECT id, full_name, email, role, is_active FROM users WHERE id = $1",
    [userId],
  );
  // A token can outlive its account (deleted or disabled after login).
  if (!rows[0] || !rows[0].is_active) throw new ApiError(401, "UNAUTHORIZED", "Invalid or expired token");
  return toUser(rows[0]);
}
