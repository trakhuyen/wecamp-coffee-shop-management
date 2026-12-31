// Top bar ("Top bar 1200×72" in Figma): page title + subtitle on the left,
// global search and the notification bell on the right.
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Icon from './Icon';
import NotificationBell from './NotificationBell';

export { STOCK_CHANGED, notifyStockChanged } from '../utils/stockEvents';

export default function PageHeader({ title, subtitle, breadcrumb }) {
  const navigate = useNavigate();
  const [q, setQ] = useState('');

  const submit = (e) => {
    e.preventDefault();
    const term = q.trim();
    navigate(term ? `/inventory?search=${encodeURIComponent(term)}` : '/inventory');
  };

  return (
    <header className="flex flex-wrap items-center justify-between gap-4 border-b border-cream-200 px-6 py-4 lg:px-8">
      <div className="min-w-0">
        <h1 className="truncate text-2xl font-semibold text-ink-900">{title}</h1>
        {breadcrumb ?? (subtitle && <p className="mt-0.5 text-xs text-ink-500">{subtitle}</p>)}
      </div>
      <div className="flex items-center gap-3">
        <form onSubmit={submit} role="search" className="relative">
          <label htmlFor="global-search" className="sr-only">
            Search ingredient by name, SKU or category
          </label>
          <Icon name="search" size={16} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-ink-700" />
          <input
            id="global-search"
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search name, SKU or category…"
            className="h-10 w-56 rounded-xl border border-cream-300 bg-white pr-3 pl-9 text-sm placeholder:text-ink-500 focus:border-brand-500 focus:ring-2 focus:ring-brand-100 focus:outline-none xl:w-72"
          />
        </form>
        <NotificationBell />
      </div>
    </header>
  );
}

/** Page body padding that matches the top bar. */
export function PageBody({ children, className = '' }) {
  return <div className={`flex flex-col gap-5 px-6 py-6 lg:px-8 ${className}`}>{children}</div>;
}
