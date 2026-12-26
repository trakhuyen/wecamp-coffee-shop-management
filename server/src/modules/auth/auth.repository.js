// SQL for the users table. Functions that take `db` also run inside a transaction client.
import { query } from "../../config/db.js";

const defaultDb = { query };

export async function findUserByEmail(email) {
  const { rows } = await query(
    `SELECT id, full_name, email, role, password_hash, is_active
       FROM users
      WHERE lower(email) = lower($1)`,
    [email],
  );
  return rows[0];
}

export async function findUserById(id) {
  const { rows } = await query(
    "SELECT id, full_name, email, role, is_active FROM users WHERE id = $1",
    [id],
  );
  return rows[0];
}

export async function findActiveUserId(id, db = defaultDb) {
  const { rows } = await db.query("SELECT id FROM users WHERE id = $1 AND is_active = TRUE", [id]);
  return rows[0]?.id ?? null;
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
