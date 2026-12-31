// Loads notifications once for the whole app shell and remembers which ones each user has read.
// Read state is kept in this browser (localStorage), not on the server.
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { listItems } from '../api/items';
import { listMovements } from '../api/movements';
import { MAX_LIST_LIMIT } from '../api/client';
import useAsync from '../hooks/useAsync';
import useAuth from '../hooks/useAuth';
import { NOTIFICATION_DAYS, buildNotifications } from '../utils/notifications';
import { isoDay } from '../utils/stock';
import { STOCK_CHANGED } from '../utils/stockEvents';

const REFRESH_MS = 60 * 1000;
const NotificationsContext = createContext(null);
const storageKey = (userId) => `freshbrew-notifications-read:${userId}`;

function loadRead(userId) {
  try {
    return JSON.parse(localStorage.getItem(storageKey(userId))) ?? [];
  } catch {
    return [];
  }
}

async function loadNotifications() {
  const [items, movements] = await Promise.all([
    listItems({ limit: MAX_LIST_LIMIT }),
    listMovements({ from: isoDay(NOTIFICATION_DAYS - 1), limit: MAX_LIST_LIMIT }),
  ]);
  return buildNotifications(items.rows, movements.rows);
}

export function NotificationsProvider({ children }) {
  const { user } = useAuth();
  const userId = user?.id;
  const { data, error, loading, reload } = useAsync(loadNotifications, []);
  const [readIds, setReadIds] = useState(() => loadRead(userId));

  // Own changes show at once; changes made by other people within a minute or when coming back to the tab.
  useEffect(() => {
    const refresh = () => {
      if (!document.hidden) reload();
    };
    const timer = setInterval(refresh, REFRESH_MS);
    window.addEventListener(STOCK_CHANGED, reload);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      clearInterval(timer);
      window.removeEventListener(STOCK_CHANGED, reload);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [reload]);

  const markRead = useCallback(
    (ids) => {
      const listed = new Set((data ?? []).map((n) => n.id));
      // Ids that dropped off the list never come back, so they are not kept.
      const next = [...new Set([...readIds, ...ids])].filter((id) => listed.has(id));
      setReadIds(next);
      try {
        localStorage.setItem(storageKey(userId), JSON.stringify(next));
      } catch {
        /* storage unavailable: read state lasts until reload */
      }
    },
    [data, readIds, userId],
  );

  const value = useMemo(() => {
    const read = new Set(readIds);
    const notifications = (data ?? []).map((n) => ({ ...n, unread: !read.has(n.id) }));
    return {
      notifications,
      unreadCount: notifications.filter((n) => n.unread).length,
      loading: loading && !data,
      error: data ? null : error,
      reload,
      markRead: (id) => markRead([id]),
      markAllRead: () => markRead(notifications.map((n) => n.id)),
    };
  }, [data, error, loading, markRead, readIds, reload]);

  return <NotificationsContext.Provider value={value}>{children}</NotificationsContext.Provider>;
}

export function useNotifications() {
  const ctx = useContext(NotificationsContext);
  if (!ctx) throw new Error('useNotifications must be used inside <NotificationsProvider>');
  return ctx;
}
