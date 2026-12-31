// Auth business logic: password check, JWT issue/verify, owner sign-up and staff accounts
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import env from "../../config/env.js";
import withTransaction from "../../config/transaction.js";
import ApiError from "../../utils/apiError.js";
import {
  findStaff,
  findUserByEmail,
  findUserById,
  hasActiveOwner,
  insertUser,
  lockSignup,
  updateStaff as updateStaffRow,
} from "./auth.repository.js";

const BCRYPT_ROUNDS = 10;

// Compared against when the email does not exist, so a wrong email takes as long
// as a wrong password and response time does not reveal which emails are registered.
const DUMMY_HASH = bcrypt.hashSync("freshbrew-dummy-password", 10);

function jwtSecret() {
  const secret = env.jwtSecret;
  if (!secret) throw new Error("JWT_SECRET is not set");
  return secret;
}

export function toUser(row) {
  return {
    id: row.id,
    fullName: row.full_name,
    email: row.email,
    role: row.role,
    canEditInventory: row.role === "OWNER" || row.can_edit_inventory === true,
  };
}

function toStaff(row) {
  return { ...toUser(row), isActive: row.is_active, createdAt: row.created_at };
}

function issueToken(user) {
  return jwt.sign({ role: user.role }, jwtSecret(), {
    subject: user.id,
    expiresIn: env.jwtExpiresIn,
  });
}

export async function login({ email, password }) {
  const user = await findUserByEmail(email);

  const passwordOk = await bcrypt.compare(password, user?.password_hash ?? DUMMY_HASH);
  if (!user || !user.password_hash || !passwordOk) {
    throw new ApiError(401, "INVALID_CREDENTIALS", "Email or password is incorrect");
  }
  if (!user.is_active) throw new ApiError(403, "ACCOUNT_DISABLED", "This account is disabled");

  return { token: issueToken(user), user: toUser(user) };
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
  const user = await findUserById(userId);
  // A token can outlive its account (deleted or disabled after login).
  if (!user || !user.is_active) throw new ApiError(401, "UNAUTHORIZED", "Invalid or expired token");
  return toUser(user);
}

/** One shop, one owner: sign-up closes once an active owner exists (unless OPEN_OWNER_SIGNUP=true). */
export async function isSignupOpen(db) {
  return env.openOwnerSignup || !(await hasActiveOwner(db));
}

async function assertSignupOpen(db) {
  if (!(await isSignupOpen(db))) {
    throw new ApiError(403, "SIGNUP_CLOSED", "This shop already has an owner. Ask the owner for a staff account.");
  }
}

function rethrowDuplicateEmail(err) {
  if (err.code === "23505") throw new ApiError(409, "EMAIL_TAKEN", "This email is already in use");
  throw err;
}

/** Creates the owner account and signs it in. */
export async function register({ fullName, email, password }) {
  await assertSignupOpen(); // cheap check first, so a closed sign-up never pays for hashing
  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
  const row = await withTransaction(async (client) => {
    await lockSignup(client);
    await assertSignupOpen(client);
    return insertUser({ fullName, email, passwordHash, role: "OWNER" }, client);
  }).catch(rethrowDuplicateEmail);
  return { token: issueToken(row), user: toUser(row) };
}

export async function listStaff() {
  return (await findStaff()).map(toStaff);
}

export async function createStaff({ fullName, email, password, canEditInventory }) {
  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
  const row = await insertUser({
    fullName,
    email,
    passwordHash,
    role: "STAFF",
    canEditInventory,
  }).catch(rethrowDuplicateEmail);
  return toStaff(row);
}

/** Rename, lock / unlock a staff account, set a new password or change what it may edit. */
export async function updateStaff(id, { isActive, password, canEditInventory, fullName }) {
  const passwordHash = password ? await bcrypt.hash(password, BCRYPT_ROUNDS) : undefined;
  const row = await updateStaffRow(id, { isActive, passwordHash, canEditInventory, fullName });
  if (!row) throw new ApiError(404, "NOT_FOUND", "Staff account not found");
  return toStaff(row);
}
