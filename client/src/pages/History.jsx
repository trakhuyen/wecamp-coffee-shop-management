// #12 Global movement history. Route: /history
// Filters (itemId, type, from, to, page) live in the URL and are sent to GET /api/v1/movements.
import { useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { listMovements } from '../api/movements';
import useAsync from '../hooks/useAsync';
import PageHeader, { PageBody } from '../components/PageHeader';
import Pagination, { rangeText } from '../components/Pagination';
import { Card, EmptyState, ErrorState, Spinner } from '../components/States';
import { useToast } from '../components/Toast';
import HistoryFilters from '../components/history/HistoryFilters';
import HistoryTable from '../components/history/HistoryTable';

const PAGE_SIZE = 15;
const KEYS = ['itemId', 'from', 'to', 'type'];

export default function History() {
  const [params, setParams] = useSearchParams();
  const f = Object.fromEntries(KEYS.map((k) => [k, params.get(k) ?? '']));
  const page = Number(params.get('page')) || 1;
  const validRange = !(f.from && f.to && f.from > f.to);
  const toast = useToast();

  const { data, loading, error, reload } = useAsync(
    () => (validRange ? listMovements({ ...f, page, limit: PAGE_SIZE }) : Promise.resolve(null)),
    [f.itemId, f.from, f.to, f.type, page, validRange],
  );

  useEffect(() => {
    if (error) toast.error(error.message);
  }, [error, toast]);

  const update = (patch) => {
    const next = new URLSearchParams(params);
    Object.entries(patch).forEach(([k, v]) => (v ? next.set(k, String(v)) : next.delete(k)));
    if (!('page' in patch)) next.delete('page');
    setParams(next, { replace: true });
  };
  const filtered = KEYS.some((k) => f[k]);

  return (
    <>
      <PageHeader title="History" subtitle="All stock movements · filter by ingredient, date range and type" />
      <PageBody>
        <HistoryFilters {...f} onChange={update} />
        <Card className="overflow-hidden">
          {!validRange ? (
            <EmptyState icon="calendar" title="Check the date range" hint="The start date must be on or before the end date." />
          ) : !data && !error ? (
            <Spinner />
          ) : error ? (
            <ErrorState error={error} onRetry={reload} />
          ) : data.rows.length === 0 ? (
            filtered ? (
              <EmptyState icon="search" title="No movements match these filters" hint="Try a wider date range, another type, or reset the filters." />
            ) : (
              <EmptyState icon="history" title="No stock movements yet" hint="Every stock in, stock out and adjustment will be listed here." />
            )
          ) : (
            <>
              <div className={loading ? 'opacity-60 transition' : 'transition'}>
                <HistoryTable movements={data.rows} />
              </div>
              <Pagination summary={`${rangeText(data, 'movements')} · newest first`} page={data.page} pages={data.pages} onPage={(p) => update({ page: p })} />
            </>
          )}
        </Card>
      </PageBody>
    </>
  );
}
