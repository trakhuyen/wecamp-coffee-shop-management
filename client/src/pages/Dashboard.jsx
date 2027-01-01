// #14 Inventory dashboard. Route: /
// Must have: 4 summary cards, low-stock alerts, recent activity (GET /api/v1/dashboard/summary).
// #80 Role-based charts: OWNER (stock-value + usage-value in VNĐ) vs STAFF (stock-status + restock-items).
// Nice to have: "Most used" (GET /api/v1/dashboard/usage-stats). Set SHOW_MOST_USED = false to hide it.
import { useEffect, useState } from 'react';
import { getStoredAuth, subscribeAuth } from '../api/auth';
import {
  getDashboardSummary,
  getStockValue,
  getUsageStats,
  getUsageValue,
} from '../api/dashboard';
import useAsync from '../hooks/useAsync';
import PageHeader, { PageBody, STOCK_CHANGED } from '../components/PageHeader';
import { Card, ErrorState, Spinner } from '../components/States';
import { useToast } from '../components/Toast';
import useItemActions from '../components/inventory/useItemActions';
import GreetingCard from '../components/dashboard/GreetingCard';
import SummaryCards from '../components/dashboard/StatCards';
import StockValueByCategoryChart from '../components/dashboard/StockValueByCategoryChart';
import UsageValueChart from '../components/dashboard/UsageValueChart';
import RestockAlerts from '../components/dashboard/RestockAlerts';
import RecentActivity from '../components/dashboard/RecentActivity';
import MostUsedCard from '../components/dashboard/MostUsedCard';

const SHOW_MOST_USED = false;

export default function Dashboard() {
  const [days, setDays] = useState(7);
  const [granularity, setGranularity] = useState('day');
  const [auth, setAuth] = useState(() => getStoredAuth());
  const toast = useToast();

  useEffect(() => subscribeAuth(() => setAuth(getStoredAuth())), []);

  const role = auth.user?.role ?? null;
  const isOwner = role === 'OWNER';

  // Loads fresh numbers every time the page is opened (useAsync runs on mount).
  const summary = useAsync(() => getDashboardSummary(), [role]);
  const stockValue = useAsync(
    () => (isOwner ? getStockValue() : Promise.resolve(null)),
    [isOwner, role]
  );
  const usageValue = useAsync(
    () => (isOwner ? getUsageValue(granularity) : Promise.resolve(null)),
    [isOwner, role, granularity]
  );
  const usage = useAsync(() => (SHOW_MOST_USED ? getUsageStats(days) : Promise.resolve(null)), [days]);
  const actions = useItemActions();

  const { reload: reloadSummary } = summary;
  const { reload: reloadStockValue } = stockValue;
  const { reload: reloadUsageValue } = usageValue;
  const { reload: reloadUsage } = usage;

  // Refresh after a stock movement made from this page (or anywhere that fires the event).
  useEffect(() => {
    const onChange = () => {
      reloadSummary();
      if (isOwner) {
        reloadStockValue();
        reloadUsageValue();
      }
      reloadUsage();
    };
    window.addEventListener(STOCK_CHANGED, onChange);
    return () => window.removeEventListener(STOCK_CHANGED, onChange);
  }, [isOwner, reloadSummary, reloadStockValue, reloadUsageValue, reloadUsage]);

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
            <GreetingCard alerts={s.lowStockItems} onRestock={(it) => actions.openStock(it, 'IN')} />
            <SummaryCards summary={s} isOwner={isOwner} />
            {isOwner && (
              <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
                <StockValueByCategoryChart
                  data={stockValue.data}
                  loading={stockValue.loading}
                  error={stockValue.error}
                  onRetry={stockValue.reload}
                />
                <UsageValueChart
                  data={usageValue.data}
                  loading={usageValue.loading}
                  error={usageValue.error}
                  onRetry={usageValue.reload}
                  granularity={granularity}
                  onGranularityChange={setGranularity}
                />
              </div>
            )}
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
              <RestockAlerts items={s.lowStockItems} onStockIn={(it) => actions.openStock(it, 'IN')} />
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
