import pool from "../../config/db.js";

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
    `SELECT id, name, contact_person, phone, email, notes, created_at, updated_at
     FROM suppliers
     WHERE deleted_at IS NULL
     ORDER BY name ASC`
  );
  return rows.map(toSupplier);
}
