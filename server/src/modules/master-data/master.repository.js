// SQL for categories, units and suppliers. Returns raw rows; mapping happens in master.service.js.
import { query } from "../../config/db.js";

const SUPPLIER_COLUMNS =
  "id, name, contact_person, phone, email, notes, created_at, updated_at";

// API field -> column for PATCH /suppliers/:id.
const SUPPLIER_FIELD_COLUMNS = Object.freeze({
  name: "name",
  contactPerson: "contact_person",
  phone: "phone",
  email: "email",
  notes: "notes",
});

export async function findAllCategories() {
  const { rows } = await query(
    "SELECT id, name, description, created_at FROM categories ORDER BY name ASC"
  );
  return rows;
}

export async function findAllUnits() {
  const { rows } = await query("SELECT id, code, name, created_at FROM units ORDER BY name ASC");
  return rows;
}

export async function findActiveSuppliers() {
  const { rows } = await query(
    `SELECT ${SUPPLIER_COLUMNS}
     FROM suppliers
     WHERE deleted_at IS NULL
     ORDER BY name ASC`
  );
  return rows;
}

export async function insertSupplier({ name, contactPerson, phone, email, notes }) {
  const { rows } = await query(
    `INSERT INTO suppliers (name, contact_person, phone, email, notes)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING ${SUPPLIER_COLUMNS}`,
    [name, contactPerson, phone, email, notes]
  );
  return rows[0];
}

/** Updates the given fields of an active supplier; returns the row, or undefined if not found. */
export async function updateSupplierFields(id, changes) {
  const fields = Object.keys(SUPPLIER_FIELD_COLUMNS).filter((field) => changes[field] !== undefined);
  const assignments = fields.map((field, i) => `${SUPPLIER_FIELD_COLUMNS[field]} = $${i + 2}`);
  const values = fields.map((field) => changes[field]);

  const { rows } = await query(
    `UPDATE suppliers
     SET ${assignments.join(", ")}, updated_at = NOW()
     WHERE id = $1 AND deleted_at IS NULL
     RETURNING ${SUPPLIER_COLUMNS}`,
    [id, ...values]
  );
  return rows[0];
}

export async function softDeleteSupplier(id) {
  const { rows } = await query(
    `UPDATE suppliers
     SET deleted_at = NOW(), updated_at = NOW()
     WHERE id = $1 AND deleted_at IS NULL
     RETURNING id, deleted_at`,
    [id]
  );
  return rows[0];
}

/** Hard delete; throws Postgres error 23503 when items still reference the category. */
export async function deleteCategoryById(id) {
  const { rows } = await query("DELETE FROM categories WHERE id = $1 RETURNING id", [id]);
  return rows[0];
}
