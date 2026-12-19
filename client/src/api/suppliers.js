import { USE_MOCK, http } from './client';
import { mockDb } from './mock/db';

const MOCK_STORAGE_KEY = 'wecamp_mock_suppliers';

const getId = (supplier) => supplier?.id ?? supplier?._id;

const isActive = (supplier) =>
  supplier?.active !== false &&
  supplier?.isActive !== false &&
  supplier?.is_active !== false;

function normaliseRows(payload) {
  const data = payload?.data ?? payload;

  const rows = Array.isArray(data)
    ? data
    : data?.items ?? data?.rows ?? [];

  return rows.filter(isActive);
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

  const rows = Array.isArray(result)
    ? result
    : result?.data ?? [];

  localStorage.setItem(MOCK_STORAGE_KEY, JSON.stringify(rows));

  return rows;
}

function saveMockSuppliers(rows) {
  localStorage.setItem(MOCK_STORAGE_KEY, JSON.stringify(rows));
}

export async function listSuppliers() {
  if (USE_MOCK) {
    const rows = await readMockSuppliers();
    return rows.filter(isActive);
  }

  const result = await http('GET', '/suppliers');
  return normaliseRows(result);
}

export async function createSupplier(payload) {
  if (USE_MOCK) {
    const rows = await readMockSuppliers();

    const supplier = {
      id:
        typeof crypto !== 'undefined' && crypto.randomUUID
          ? crypto.randomUUID()
          : String(Date.now()),
      ...payload,
      active: true,
    };

    rows.push(supplier);
    saveMockSuppliers(rows);

    return supplier;
  }

  const result = await http('POST', '/suppliers', {
    body: payload,
  });

  return result.data;
}

export async function updateSupplier(id, payload) {
  if (USE_MOCK) {
    const rows = await readMockSuppliers();

    const index = rows.findIndex(
      (supplier) => String(getId(supplier)) === String(id)
    );

    if (index === -1) {
      throw new Error('Supplier not found');
    }

    rows[index] = {
      ...rows[index],
      ...payload,
    };

    saveMockSuppliers(rows);

    return rows[index];
  }

  const result = await http('PUT', `/suppliers/${id}`, {
    body: payload,
  });

  return result.data;
}

export async function deleteSupplier(id) {
  if (USE_MOCK) {
    const rows = await readMockSuppliers();

    const updatedRows = rows.map((supplier) => {
      if (String(getId(supplier)) !== String(id)) {
        return supplier;
      }

      return {
        ...supplier,
        active: false,
      };
    });

    saveMockSuppliers(updatedRows);

    return true;
  }

  await http('DELETE', `/suppliers/${id}`);

  return true;
}