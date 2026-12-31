// #14 Inventory dashboard. Route: /
// Must have: 4 summary cards, low-stock alerts, recent activity (GET /api/v1/dashboard/summary).
// Nice to have: "Most used" (GET /api/v1/dashboard/usage-stats). Set SHOW_MOST_USED = false to hide it.
import { useEffect, useState } from 'react';
import { getDashboardSummary, getUsageStats } from '../api/dashboard';
import useAsync from '../hooks/useAsync';
import useAuth from '../hooks/useAuth';
import PageHeader, { PageBody, STOCK_CHANGED } from '../components/PageHeader';
import { Card, ErrorState, Spinner } from '../components/States';
import { useToast } from '../components/Toast';
import useItemActions from '../components/inventory/useItemActions';
import GreetingCard from '../components/dashboard/GreetingCard';
import SummaryCards from '../components/dashboard/StatCards';
import RestockAlerts from '../components/dashboard/RestockAlerts';
import RecentActivity from '../components/dashboard/RecentActivity';
import MostUsedCard from '../components/dashboard/MostUsedCard';

const SHOW_MOST_USED = true;

export default function Dashboard() {
  const [days, setDays] = useState(7);
  const toast = useToast();
  const { canEditInventory } = useAuth();

  // Loads fresh numbers every time the page is opened (useAsync runs on mount).
  const summary = useAsync(() => getDashboardSummary(), []);
  const usage = useAsync(() => (SHOW_MOST_USED ? getUsageStats(days) : Promise.resolve(null)), [days]);
  const actions = useItemActions();
  // Staff without edit permission see the alerts but not the buttons that change stock.
  const stockIn = canEditInventory ? (it) => actions.openStock(it, 'IN') : undefined;

  const { reload: reloadSummary } = summary;
  const { reload: reloadUsage } = usage;

  // Refresh after a stock movement made from this page (or anywhere that fires the event).
  useEffect(() => {
    const onChange = () => {
      reloadSummary();
      reloadUsage();
    };
    window.addEventListener(STOCK_CHANGED, onChange);
    return () => window.removeEventListener(STOCK_CHANGED, onChange);
  }, [reloadSummary, reloadUsage]);

  useEffect(() => {
    if (summary.error) toast.error(summary.error.message);
  }, [summary.error, toast]);

  const now = new Date();
  const today = `${now.toLocaleDateString('en-GB', { weekday: 'long' })}, ${now.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}`;
  const s = summary.data;

  return (
    <>
      <PageHeader title="Dashboard" subtitle={`${today} · Inventory overview`} />
      <PageBody>
        {!s && !summary.error ? (
          <Spinner label="Loading dashboard…" />
        ) : summary.error ? (
          <Card>
            <ErrorState error={summary.error} onRetry={summary.reload} />
          </Card>
        ) : (
          <>
            <GreetingCard alerts={s.lowStockItems} onRestock={stockIn} />
            <SummaryCards summary={s} />
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
              <RestockAlerts items={s.lowStockItems} onStockIn={stockIn} />
              <RecentActivity movements={s.recentActivity.slice(0, 10)} />
            </div>
            {SHOW_MOST_USED && (
              <MostUsedCard data={usage.data} loading={usage.loading} error={usage.error} onRetry={usage.reload} days={days} onDaysChange={setDays} />
            )}
          </>
        )}
      </PageBody>
      {actions.dialogs}
    </>
  );
}
