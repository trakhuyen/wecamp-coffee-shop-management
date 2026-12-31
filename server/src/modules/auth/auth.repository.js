// SQL for the users table. Functions that take `db` also run inside a transaction client.
import { query } from "../../config/db.js";

const defaultDb = { query };

export async function findUserByEmail(email) {
  const { rows } = await query(
    `SELECT id, full_name, email, role, password_hash, is_active, can_edit_inventory
       FROM users
      WHERE lower(email) = lower($1)`,
    [email],
  );
  return rows[0];
}

export async function findUserById(id) {
  const { rows } = await query(
    "SELECT id, full_name, email, role, is_active, can_edit_inventory FROM users WHERE id = $1",
    [id],
  );
  return rows[0];
}

export async function findActiveUserId(id, db = defaultDb) {
  const { rows } = await db.query("SELECT id FROM users WHERE id = $1 AND is_active = TRUE", [id]);
  return rows[0]?.id ?? null;
}

/** Serialises sign-ups until the transaction ends, so two people cannot both become the first owner. */
export async function lockSignup(client) {
  await client.query("SELECT pg_advisory_xact_lock(hashtext('freshbrew-owner-signup'))");
}

export async function hasActiveOwner(db = defaultDb) {
  const { rows } = await db.query(
    "SELECT EXISTS (SELECT 1 FROM users WHERE role = 'OWNER' AND is_active = TRUE) AS found"
  );
  return rows[0].found;
}

export async function insertUser({ fullName, email, passwordHash, role, canEditInventory = false }, db = defaultDb) {
  const { rows } = await db.query(
    `INSERT INTO users (full_name, email, password_hash, role, can_edit_inventory)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id, full_name, email, role, is_active, can_edit_inventory, created_at`,
    [fullName, email, passwordHash, role, canEditInventory]
  );
  return rows[0];
}

export async function findStaff() {
  const { rows } = await query(
    `SELECT id, full_name, email, role, is_active, can_edit_inventory, created_at
       FROM users
      WHERE role = 'STAFF'
      ORDER BY is_active DESC, full_name ASC`
  );
  return rows;
}

/** Updates a STAFF row only, so this can never lock an owner out. Fields left undefined are kept. */
export async function updateStaff(id, { isActive, passwordHash, canEditInventory, fullName }) {
  const { rows } = await query(
    `UPDATE users
        SET is_active = COALESCE($2, is_active),
            password_hash = COALESCE($3, password_hash),
            can_edit_inventory = COALESCE($4, can_edit_inventory),
            full_name = COALESCE($5, full_name),
            updated_at = NOW()
      WHERE id = $1 AND role = 'STAFF'
      RETURNING id, full_name, email, role, is_active, can_edit_inventory, created_at`,
    [id, isActive ?? null, passwordHash ?? null, canEditInventory ?? null, fullName ?? null]
  );
  return rows[0];
}

/** First active owner (or any active user), used when a write has no logged-in user. */
export async function findDefaultOwnerId(db = defaultDb) {
  const { rows } = await db.query(
    `SELECT id
     FROM users
     WHERE is_active = TRUE
     ORDER BY (role = 'OWNER') DESC, created_at ASC
     LIMIT 1`
  );
  return rows[0]?.id ?? null;
}
