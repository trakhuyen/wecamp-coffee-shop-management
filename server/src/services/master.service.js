// Master data rules (categories, units, suppliers). SQL lives in master.repository.js.
import ApiError from "../utils/apiError.js";
import * as masterRepository from "../repositories/master.repository.js";

const PG_FOREIGN_KEY_VIOLATION = "23503";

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

// Optional text fields are stored as NULL rather than empty strings.
const emptyToNull = (value) => value || null;

export async function listCategories() {
  return (await masterRepository.findAllCategories()).map(toCategory);
}

export async function listUnits() {
  return (await masterRepository.findAllUnits()).map(toUnit);
}

export async function listSuppliers() {
  return (await masterRepository.findActiveSuppliers()).map(toSupplier);
}

export async function createSupplier({ name, contactPerson, phone, email, notes }) {
  const row = await masterRepository.insertSupplier({
    name,
    contactPerson: emptyToNull(contactPerson),
    phone: emptyToNull(phone),
    email: emptyToNull(email),
    notes: emptyToNull(notes),
  });
  return toSupplier(row);
}

export async function updateSupplier(id, changes) {
  const normalized = Object.fromEntries(
    Object.entries(changes)
      .filter(([, value]) => value !== undefined)
      .map(([field, value]) => [field, emptyToNull(value)])
  );

  const row = await masterRepository.updateSupplierFields(id, normalized);
  if (!row) throw new ApiError(404, "NOT_FOUND", "Supplier not found");
  return toSupplier(row);
}

export async function deleteSupplier(id) {
  const row = await masterRepository.softDeleteSupplier(id);
  if (!row) throw new ApiError(404, "NOT_FOUND", "Supplier not found");
  return { id: row.id, deletedAt: row.deleted_at };
}

export async function deleteCategory(id) {
  let row;
  try {
    row = await masterRepository.deleteCategoryById(id);
  } catch (err) {
    if (err.code === PG_FOREIGN_KEY_VIOLATION) {
      throw new ApiError(409, "RESOURCE_IN_USE", "Category is still used by inventory items");
    }
    throw err;
  }
  if (!row) throw new ApiError(404, "NOT_FOUND", "Category not found");
  return { id: row.id };
}
