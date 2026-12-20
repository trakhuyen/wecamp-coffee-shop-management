import pool from "../../config/db.js";
import ApiError from "../../utils/apiError.js";

const PG_FOREIGN_KEY_VIOLATION = "23503";

const SUPPLIER_COLUMNS =
  "id, name, contact_person, phone, email, notes, created_at, updated_at";

const SUPPLIER_FIELD_COLUMNS = Object.freeze({
  name: "name",
  contactPerson: "contact_person",
  phone: "phone",
  email: "email",
  notes: "notes",
});

const toCategory = (row) => ({
  id: row.id,
  name: row.name,
  description: row.description,
  createdAt: row.created_at,
});

const toUnit = (row) => ({
  id: row.id,
  code: row.code,
  name: row.name,
  createdAt: row.created_at,
});

const toSupplier = (row) => ({
  id: row.id,
  name: row.name,
  contactPerson: row.contact_person,
  phone: row.phone,
  email: row.email,
  notes: row.notes,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

export async function listCategories() {
  const { rows } = await pool.query(
    "SELECT id, name, description, created_at FROM categories ORDER BY name ASC"
  );
  return rows.map(toCategory);
}

export async function listUnits() {
  const { rows } = await pool.query(
    "SELECT id, code, name, created_at FROM units ORDER BY name ASC"
  );
  return rows.map(toUnit);
}

export async function listSuppliers() {
  const { rows } = await pool.query(
    `SELECT ${SUPPLIER_COLUMNS}
     FROM suppliers
     WHERE deleted_at IS NULL
     ORDER BY name ASC`
  );
  return rows.map(toSupplier);
}

export async function createSupplier({ name, contactPerson, phone, email, notes }) {
  const { rows } = await pool.query(
    `INSERT INTO suppliers (name, contact_person, phone, email, notes)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING ${SUPPLIER_COLUMNS}`,
    [name, contactPerson || null, phone || null, email || null, notes || null]
  );
  return toSupplier(rows[0]);
}

export async function updateSupplier(id, changes) {
  const fields = Object.keys(SUPPLIER_FIELD_COLUMNS).filter((field) => changes[field] !== undefined);
  const assignments = fields.map((field, i) => `${SUPPLIER_FIELD_COLUMNS[field]} = $${i + 2}`);
  const values = fields.map((field) => changes[field] || null);

  const { rows } = await pool.query(
    `UPDATE suppliers
     SET ${assignments.join(", ")}, updated_at = NOW()
     WHERE id = $1 AND deleted_at IS NULL
     RETURNING ${SUPPLIER_COLUMNS}`,
    [id, ...values]
  );
  if (rows.length === 0) throw new ApiError(404, "NOT_FOUND", "Supplier not found");
  return toSupplier(rows[0]);
}

export async function deleteSupplier(id) {
  const { rows } = await pool.query(
    `UPDATE suppliers
     SET deleted_at = NOW(), updated_at = NOW()
     WHERE id = $1 AND deleted_at IS NULL
     RETURNING id, deleted_at`,
    [id]
  );
  if (rows.length === 0) throw new ApiError(404, "NOT_FOUND", "Supplier not found");
  return { id: rows[0].id, deletedAt: rows[0].deleted_at };
}

export async function deleteCategory(id) {
  let result;
  try {
    result = await pool.query("DELETE FROM categories WHERE id = $1 RETURNING id", [id]);
  } catch (err) {
    if (err.code === PG_FOREIGN_KEY_VIOLATION) {
      throw new ApiError(409, "RESOURCE_IN_USE", "Category is still used by inventory items");
    }
    throw err;
  }
  if (result.rows.length === 0) throw new ApiError(404, "NOT_FOUND", "Category not found");
  return { id: result.rows[0].id };
}
