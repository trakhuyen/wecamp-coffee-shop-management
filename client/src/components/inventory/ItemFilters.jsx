// #12 Search / filter bar for the Inventory page. Values live in the URL (?search=&categoryId=&status=).
import { useEffect, useState } from 'react';
import Icon from '../Icon';
import { selectClass } from '../FormField';
import { listCategories } from '../../api/masterData';
import { STATUS_LABEL } from '../../utils/stock';

export default function ItemFilters({ search, categoryId, status, onChange, onReset }) {
  const [categories, setCategories] = useState([]);
  useEffect(() => {
    listCategories()
      .then(setCategories)
      .catch(() => setCategories([]));
  }, []);
  const hasFilters = search || categoryId || status;

  return (
    <div className="flex flex-1 flex-wrap items-center gap-3">
      <div className="relative w-full sm:w-72">
        <label htmlFor="item-search" className="sr-only">
          Search by name, SKU or category
        </label>
        <Icon name="search" size={17} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-ink-700" />
        <input
          id="item-search"
          type="search"
          value={search}
          onChange={(e) => onChange({ search: e.target.value })}
          placeholder="Search name, SKU or category…"
          className="h-11 w-full rounded-xl border border-cream-300 bg-white pr-3 pl-10 text-sm placeholder:text-ink-500 focus:border-brand-500 focus:ring-2 focus:ring-brand-100 focus:outline-none"
        />
      </div>

      <label className="sr-only" htmlFor="filter-category">
        Category
      </label>
      <select id="filter-category" className={selectClass(false, 'w-auto min-w-40')} value={categoryId} onChange={(e) => onChange({ categoryId: e.target.value })}>
        <option value="">All categories</option>
        {categories.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </select>

      <label className="sr-only" htmlFor="filter-status">
        Status
      </label>
      <select id="filter-status" className={selectClass(false, 'w-auto min-w-36')} value={status} onChange={(e) => onChange({ status: e.target.value })}>
        <option value="">All status</option>
        <option value="LOW,OUT">Needs restock</option>
        {Object.entries(STATUS_LABEL).map(([value, label]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </select>

      {hasFilters && (
        <button type="button" onClick={onReset} className="px-1 text-sm font-semibold text-brand-700 hover:underline">
          Reset filters
        </button>
      )}
    </div>
  );
}
