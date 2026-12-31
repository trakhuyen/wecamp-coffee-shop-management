// Every notification of the last days. Route: /notifications ("See all" in the bell popover).
import Button from '../components/Button';
import NotificationList from '../components/NotificationList';
import { useNotifications } from '../components/NotificationsProvider';
import PageHeader, { PageBody } from '../components/PageHeader';
import { Card } from '../components/States';
import { NOTIFICATION_DAYS } from '../utils/notifications';

export default function Notifications() {
  const { unreadCount, markAllRead } = useNotifications();
  return (
    <>
      <PageHeader title="Notifications" subtitle={`Stock changes from the last ${NOTIFICATION_DAYS} days`} />
      <PageBody>
        <div className="mx-auto w-full max-w-2xl">
          <div className="mb-3 flex items-center justify-between gap-3">
            <p className="text-sm text-ink-500">{unreadCount ? `${unreadCount} unread` : 'Nothing unread'}</p>
            <Button variant="secondary" size="sm" icon="check" disabled={unreadCount === 0} onClick={markAllRead}>
              Mark all as read
            </Button>
          </div>
          <Card className="px-2 py-4">
            <NotificationList />
          </Card>
        </div>
      </PageBody>
    </>
  );
}
