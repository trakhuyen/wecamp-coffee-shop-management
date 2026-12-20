import { USE_MOCK, http } from './client';
import { mockDb } from './mock/db';

const MOCK_STORAGE_KEY = 'wecamp_mock_suppliers';

function supplierId(supplier) {
  return supplier?.id ?? supplier?._id;
}

function isActive(supplier) {
  return (
    supplier?.active !== false &&
    supplier?.isActive !== false &&
    supplier?.is_active !== false &&
    !supplier?.deletedAt &&
    !supplier?.deleted_at
  );
}

function normalizeSupplier(supplier) {
  if (!supplier) return supplier;

  return {
    ...supplier,
    id: supplierId(supplier),
    name: supplier.name ?? '',
    contactPerson:
      supplier.contactPerson ??
      supplier.contact_person ??
      '',
    phone: supplier.phone ?? '',
    email: supplier.email ?? '',
    notes: supplier.notes ?? '',
  };
}

function normalizeRows(payload) {
  const data = payload?.data ?? payload;

  const rows = Array.isArray(data)
    ? data
    : data?.items ?? data?.rows ?? [];

  return rows
    .map(normalizeSupplier)
    .filter(isActive);
}

async function readMockSuppliers() {
  const saved = localStorage.getItem(MOCK_STORAGE_KEY);

  if (saved) {
    try {
      return JSON.parse(saved);
    } catch {
      localStorage.removeItem(MOCK_STORAGE_KEY);
    }
  }

  const result = await mockDb.listSuppliers();

  const rows = normalizeRows(result);

  localStorage.setItem(
    MOCK_STORAGE_KEY,
    JSON.stringify(rows),
  );

  return rows;
}

function saveMockSuppliers(rows) {
  localStorage.setItem(
    MOCK_STORAGE_KEY,
    JSON.stringify(rows),
  );
}

export async function listSuppliers() {
  if (USE_MOCK) {
    const rows = await readMockSuppliers();

    return rows
      .filter(isActive)
      .map(normalizeSupplier);
  }

  const result = await http('GET', '/suppliers');

  return normalizeRows(result);
}

export async function createSupplier(payload) {
  if (USE_MOCK) {
    const rows = await readMockSuppliers();

    const supplier = normalizeSupplier({
      id:
        typeof crypto !== 'undefined' &&
        crypto.randomUUID
          ? crypto.randomUUID()
          : String(Date.now()),
      ...payload,
      active: true,
      deletedAt: null,
    });

    rows.push(supplier);

    saveMockSuppliers(rows);

    return supplier;
  }

  const result = await http('POST', '/suppliers', {
    body: payload,
  });

  return normalizeSupplier(result.data);
}

export async function updateSupplier(id, payload) {
  if (USE_MOCK) {
    const rows = await readMockSuppliers();

    const index = rows.findIndex(
      (supplier) =>
        String(supplierId(supplier)) === String(id),
    );

    if (index === -1) {
      throw new Error('Supplier not found.');
    }

    rows[index] = normalizeSupplier({
      ...rows[index],
      ...payload,
    });

    saveMockSuppliers(rows);

    return rows[index];
  }

  const result = await http(
    'PUT',
    `/suppliers/${id}`,
    {
      body: payload,
    },
  );

  return normalizeSupplier(result.data);
}

export async function deleteSupplier(id) {
  if (USE_MOCK) {
    const rows = await readMockSuppliers();

    const updatedRows = rows.map((supplier) => {
      if (
        String(supplierId(supplier)) !== String(id)
      ) {
        return supplier;
      }

      return {
        ...supplier,
        active: false,
        deletedAt: new Date().toISOString(),
      };
    });

    saveMockSuppliers(updatedRows);

    return true;
  }

  await http('DELETE', `/suppliers/${id}`);

  return true;
}