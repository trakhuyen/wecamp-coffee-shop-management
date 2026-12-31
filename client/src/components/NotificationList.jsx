// All / Unread tabs and the New / Earlier groups, shared by the bell popover and the /notifications page.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { isRecent, timeAgo } from '../utils/notifications';
import Icon from './Icon';
import { useNotifications } from './NotificationsProvider';
import { ErrorState, Spinner } from './States';

const TONE = {
  OUT: { circle: 'bg-out-bg text-out-fg', badge: 'bg-out-fg', icon: 'alert' },
  LOW: { circle: 'bg-low-bg text-low-fg', badge: 'bg-low-fg', icon: 'arrowDown' },
  OK: { circle: 'bg-ok-bg text-ok-fg', badge: 'bg-ok-fg', icon: 'check' },
};

function NotificationRow({ notification: n, onOpen }) {
  const tone = TONE[n.status];
  return (
    <li>
      <Link to={`/inventory/${n.itemId}`} onClick={() => onOpen(n)} className="flex items-center gap-3 rounded-xl px-3 py-2.5 transition hover:bg-cream-100">
        <span className={`relative flex h-12 w-12 shrink-0 items-center justify-center rounded-full ${tone.circle}`}>
          <Icon name="box" size={22} />
          <span className={`absolute -right-1 -bottom-1 flex h-5 w-5 items-center justify-center rounded-full border-2 border-white text-white ${tone.badge}`}>
            <Icon name={tone.icon} size={10} strokeWidth={3} />
          </span>
        </span>
        <span className="min-w-0 flex-1">
          <span className={`line-clamp-2 text-sm ${n.unread ? 'text-ink-900' : 'text-ink-500'}`}>
            <strong className="font-semibold">{n.itemName}</strong> {n.message}
          </span>
          <span className={`mt-0.5 block text-xs ${n.unread ? 'font-semibold text-brand-700' : 'text-ink-500'}`}>{timeAgo(n.createdAt)}</span>
        </span>
        <span className="flex w-3 shrink-0 justify-center">
          {n.unread && (
            <span className="h-3 w-3 rounded-full bg-brand-600">
              <span className="sr-only">Unread</span>
            </span>
          )}
        </span>
      </Link>
    </li>
  );
}

/** `seeAll`: optional link shown next to the first group title. `onOpen` runs after a notification is clicked. */
export default function NotificationList({ seeAll, onOpen }) {
  const { notifications, loading, error, reload, markRead } = useNotifications();
  const [tab, setTab] = useState('all');

  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (loading) return <Spinner />;

  const shown = tab === 'unread' ? notifications.filter((n) => n.unread) : notifications;
  const groups = [
    ['New', shown.filter(isRecent)],
    ['Earlier', shown.filter((n) => !isRecent(n))],
  ].filter(([, rows]) => rows.length > 0);

  const open = (n) => {
    markRead(n.id);
    onOpen?.();
  };

  return (
    <>
      <div className="flex gap-1 px-3 pb-1">
        {[
          ['all', 'All'],
          ['unread', 'Unread'],
        ].map(([key, label]) => (
          <button
            key={key}
            type="button"
            aria-pressed={tab === key}
            onClick={() => setTab(key)}
            className={`h-9 cursor-pointer rounded-full px-4 text-sm font-semibold transition ${
              tab === key ? 'bg-brand-100 text-brand-700' : 'text-ink-900 hover:bg-cream-100'
            }`}
          >
            {label}
          </button>
        ))}
      </div>
      {groups.length === 0 ? (
        <div className="px-4 py-10 text-center text-sm text-ink-500">
          <p>{tab === 'unread' ? 'You have read everything' : 'No notifications yet'}</p>
          {seeAll && notifications.length > 0 && <p className="mt-2">{seeAll}</p>}
        </div>
      ) : (
        groups.map(([title, rows], i) => (
          <section key={title} aria-label={title} className="px-1 pb-2">
            <div className="flex items-center justify-between px-3 pt-2 pb-1">
              <h3 className="text-base font-semibold text-ink-900">{title}</h3>
              {i === 0 && seeAll}
            </div>
            <ul>
              {rows.map((n) => (
                <NotificationRow key={n.id} notification={n} onOpen={open} />
              ))}
            </ul>
          </section>
        ))
      )}
    </>
  );
}
