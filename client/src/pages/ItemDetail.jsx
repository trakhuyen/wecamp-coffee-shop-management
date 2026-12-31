// #7 Item detail: metadata + full movement history (GET /items/:id and /items/:id/movements).
// Route: /inventory/:id
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { getItem } from '../api/items';
import { listItemMovements } from '../api/movements';
import useAsync from '../hooks/useAsync';
import useAuth from '../hooks/useAuth';
import Button from '../components/Button';
import StatusBadge from '../components/StatusBadge';
import PageHeader, { PageBody } from '../components/PageHeader';
import { selectClass } from '../components/FormField';
import { Card, EmptyState, ErrorState, Spinner } from '../components/States';
import HistoryTable from '../components/history/HistoryTable';
import ItemStats from '../components/history/ItemStats';
import useItemActions from '../components/inventory/useItemActions';
import { formatMoney, formatQty, isoDay } from '../utils/stock';

const RANGES = { 7: 'Last 7 days', 30: 'Last 30 days', 0: 'All time' };

const backLink = (
  <Link to="/inventory" className="text-sm font-semibold text-brand-700 hover:underline">
    Back to inventory
  </Link>
);

export default function ItemDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { canEditInventory } = useAuth();
  const [range, setRange] = useState('0');

  const item = useAsync(() => getItem(id), [id]);
  const history = useAsync(() => listItemMovements(id), [id]);

  const actions = useItemActions({
    onChanged: () => {
      item.reload();
      history.reload();
    },
    onDeleted: () => navigate('/inventory'),
  });

  if (!item.data && !item.error) {
    return (
      <>
        <PageHeader title="Ingredient" />
        <Spinner />
      </>
    );
  }
  if (item.error) {
    return (
      <>
        <PageHeader title="Ingredient" />
        <PageBody>
          <Card>
            {item.error.status === 404 ? (
              <EmptyState icon="search" title="Ingredient not found" hint="It may have been deleted, or the link is wrong." action={backLink} />
            ) : (
              <ErrorState error={item.error} onRetry={item.reload} />
            )}
          </Card>
        </PageBody>
      </>
    );
  }

  const it = item.data;
  const all = history.data ?? [];
  const rows = range === '0' ? all : all.filter((m) => new Date(m.createdAt).toLocaleDateString('en-CA') >= isoDay(Number(range) - 1));
  const facts = [
    ['SKU', it.sku || '—'],
    ['Category', it.categoryName || '—'],
    ['Unit', it.unit || '—'],
    ['Reorder level', formatQty(it.reorderLevel, it.unit)],
    ['Default supplier', it.supplierName || '—'],
    ['Unit cost', it.unitCost ? `${formatMoney(it.unitCost)} / ${it.unit}` : '—'],
  ];

  return (
    <>
      <PageHeader
        title={it.name}
        breadcrumb={
          <nav aria-label="Breadcrumb" className="mt-0.5 text-xs text-ink-500">
            <Link to="/inventory" className="hover:text-brand-700 hover:underline">
              Inventory
            </Link>{' '}
            / {it.name}
          </nav>
        }
      />
      <PageBody>
        <Card className="px-6 py-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <h2 className="text-lg font-semibold text-ink-900">{it.name}</h2>
              <StatusBadge status={it.stockStatus} />
            </div>
            {canEditInventory && (
              <div className="flex flex-wrap gap-2">
                <Button icon="arrowDown" onClick={() => actions.openStock(it, 'IN')}>
                  Stock in
                </Button>
                <Button variant="secondary" icon="arrowUp" onClick={() => actions.openStock(it, 'OUT')}>
                  Stock out
                </Button>
                <Button variant="ghost" icon="pencil" onClick={() => actions.openEdit(it)}>
                  Edit
                </Button>
                <Button variant="danger" icon="trash" onClick={() => actions.openDelete(it)}>
                  Delete
                </Button>
              </div>
            )}
          </div>
          <dl className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
            {facts.map(([label, value]) => (
              <div key={label} className="min-w-0">
                <dt className="text-xs text-ink-500">{label}</dt>
                <dd className="mt-1 truncate text-sm font-semibold text-ink-900" title={String(value)}>
                  {value}
                </dd>
              </div>
            ))}
          </dl>
        </Card>

        {history.data && <ItemStats item={it} movements={all} />}

        <Card className="overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4">
            <h2 className="text-lg font-semibold text-ink-900">Stock history</h2>
            <label htmlFor="detail-range" className="sr-only">
              Period
            </label>
            <select id="detail-range" value={range} onChange={(e) => setRange(e.target.value)} className={selectClass(false, 'w-auto')}>
              {Object.entries(RANGES).map(([v, label]) => (
                <option key={v} value={v}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          {!history.data && !history.error ? (
            <Spinner />
          ) : history.error ? (
            <ErrorState error={history.error} onRetry={history.reload} />
          ) : rows.length === 0 ? (
            <EmptyState
              icon="history"
              title={all.length ? 'No movements in this period' : 'No movements yet'}
              hint={all.length ? 'Choose a longer period to see older records.' : 'Stock in, stock out and adjustments will appear here.'}
            />
          ) : (
            <HistoryTable movements={rows} showItem={false} />
          )}
        </Card>
      </PageBody>
      {actions.dialogs}
    </>
  );
}
