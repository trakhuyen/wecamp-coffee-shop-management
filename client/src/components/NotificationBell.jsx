// Bell in the top bar: unread count, and a popover with the notification list.
import { useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import Icon from './Icon';
import NotificationList from './NotificationList';
import { useNotifications } from './NotificationsProvider';

export default function NotificationBell() {
  const { unreadCount, markAllRead } = useNotifications();
  const [open, setOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const rootRef = useRef(null);
  const buttonRef = useRef(null);
  const panelId = useId();

  const close = () => {
    setOpen(false);
    setMenuOpen(false);
  };

  useEffect(() => {
    if (!open) return undefined;
    const onPointerDown = (e) => {
      if (!rootRef.current?.contains(e.target)) close();
    };
    const onKeyDown = (e) => {
      if (e.key !== 'Escape') return;
      close();
      buttonRef.current?.focus();
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        onClick={() => (open ? close() : setOpen(true))}
        aria-label={unreadCount ? `Notifications, ${unreadCount} unread` : 'Notifications'}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        className={`relative flex h-10 w-10 cursor-pointer items-center justify-center rounded-xl border transition ${
          open ? 'border-brand-100 bg-brand-100 text-brand-700' : 'border-cream-300 bg-white text-ink-900 hover:bg-cream-50'
        }`}
      >
        <Icon name="bell" size={18} />
        {unreadCount > 0 && (
          <span className="absolute -top-1.5 -right-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-brand-700 px-1 text-[10px] font-semibold text-white">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          id={panelId}
          role="dialog"
          aria-label="Notifications"
          className="absolute top-full right-0 z-30 mt-2 flex max-h-[min(36rem,calc(100vh-6rem))] w-72 flex-col rounded-2xl border border-cream-200 bg-white shadow-xl sm:w-96"
        >
          <div className="relative flex items-center justify-between py-3 pr-3 pl-4">
            <h2 className="text-xl font-semibold text-ink-900">Notifications</h2>
            <button
              type="button"
              aria-label="Notification options"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((v) => !v)}
              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-ink-700 transition hover:bg-cream-100"
            >
              <Icon name="more" size={20} />
            </button>
            {menuOpen && (
              <div className="absolute top-12 right-3 z-10 w-48 rounded-xl border border-cream-200 bg-white p-1 shadow-lg">
                <button
                  type="button"
                  disabled={unreadCount === 0}
                  onClick={() => {
                    markAllRead();
                    setMenuOpen(false);
                  }}
                  className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-left text-sm font-medium text-ink-900 hover:bg-cream-100 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Icon name="check" size={16} />
                  Mark all as read
                </button>
              </div>
            )}
          </div>
          <div className="overflow-y-auto pb-1">
            <NotificationList
              onOpen={close}
              seeAll={
                <Link to="/notifications" onClick={close} className="text-sm font-medium text-brand-700 hover:underline">
                  See all
                </Link>
              }
            />
          </div>
          <Link
            to="/inventory?status=LOW,OUT"
            onClick={close}
            className="rounded-b-2xl border-t border-cream-200 px-4 py-3 text-center text-sm font-semibold text-brand-700 transition hover:bg-cream-50"
          >
            View all items to restock
          </Link>
        </div>
      )}
    </div>
  );
}
