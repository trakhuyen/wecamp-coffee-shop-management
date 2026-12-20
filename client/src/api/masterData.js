import { USE_MOCK, http } from './client';
import { mockDb } from './mock/db';

const call = (path, mockFn) => (USE_MOCK ? mockFn() : http('GET', path)).then((r) => r.data ?? []);

// GET /api/v1/categories, /units, /suppliers (#3). Used for form dropdowns and filters.
export const listCategories = () => call('/categories', mockDb.listCategories);
export const listUnits = () => call('/units', mockDb.listUnits);
export const listSuppliers = () => call('/suppliers', mockDb.listSuppliers);

// The three lists rarely change during a session, so they are loaded once and shared.
let cache = null;
export function getLookups({ refresh = false } = {}) {
  if (!cache || refresh) {
    cache = Promise.all([listCategories(), listUnits(), listSuppliers()])
      .then(([categories, units, suppliers]) => {
        const byId = (rows) => Object.fromEntries(rows.map((r) => [r.id, r]));
        return { categories, units, suppliers, category: byId(categories), unit: byId(units), supplier: byId(suppliers) };
      })
      .catch((err) => {
        cache = null; // retry next time
        throw err;
      });
  }
  return cache;
}
