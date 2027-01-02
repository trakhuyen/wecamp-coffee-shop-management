// App shell (#9): sidebar navigation + page outlet shared by every route.
// Add a page by adding one entry to NAV and one <Route> in App.jsx.
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { getStoredAuth, logout, subscribeAuth } from '../api/auth';
import Icon from './Icon';

const NAV = [
  { to: '/', label: 'Dashboard', icon: 'dashboard', end: true },
  { to: '/inventory', label: 'Inventory', icon: 'box' },
  { to: '/history', label: 'History', icon: 'history' },
  { to: '/recipes', label: 'Recipes', icon: 'cup' },
  { to: '/suppliers', label: 'Suppliers', icon: 'truck' },
];

const link = ({ isActive }) =>
  `flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
    isActive ? 'bg-cream-100 text-brand-800' : 'text-white/90 hover:bg-white/10'
  }`;

export default function Layout() {
  const { hash, pathname } = useLocation();
  const [auth, setAuth] = useState(() => getStoredAuth());

  useEffect(() => subscribeAuth(() => setAuth(getStoredAuth())), []);

  // Support links like "/#restock-alerts" from the bell icon.
  useEffect(() => {
    if (!hash) return undefined;
    const t = setTimeout(() => document.getElementById(hash.slice(1))?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 350);
    return () => clearTimeout(t);
  }, [hash, pathname]);

  return (
    <div className="min-h-screen md:flex">
      <aside className="flex shrink-0 flex-col bg-brand-700 p-3 text-white md:sticky md:top-0 md:h-screen md:w-60 md:rounded-r-3xl">
        <div className="flex items-center gap-2.5 px-2 py-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-cream-100 text-brand-700">
            <Icon name="cup" size={20} />
          </span>
          <span className="text-lg font-semibold">FreshBrew</span>
        </div>
        <nav className="mt-4 flex gap-1 overflow-x-auto md:flex-col" aria-label="Main">
          {NAV.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.end} className={link}>
              <Icon name={n.icon} size={18} />
              <span className="whitespace-nowrap">{n.label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="mt-3 border-t border-white/15 pt-3 md:mt-auto">
          {auth.user ? (
            <div className="flex items-center justify-between gap-2 rounded-xl bg-white/10 px-3 py-2">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-white">{auth.user.fullName}</p>
                <p className="text-[11px] uppercase tracking-wider text-white/75">{auth.user.role}</p>
              </div>
              <button
                type="button"
                onClick={logout}
                className="shrink-0 rounded-lg px-2 py-1 text-xs font-medium text-white/90 transition hover:bg-white/15"
              >
                Sign out
              </button>
            </div>
          ) : (
            <NavLink to="/login" className={link}>
              <Icon name="user" size={18} />
              <span className="whitespace-nowrap">Sign in</span>
            </NavLink>
          )}
        </div>
      </aside>
      <main className="min-w-0 flex-1">
        <Outlet />
      </main>
    </div>
  );
}
