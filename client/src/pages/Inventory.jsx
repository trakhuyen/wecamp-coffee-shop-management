// #7 Inventory list (+ #12 search / filter bar). Route: /inventory
import { useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { listItems } from '../api/items';
import useAsync from '../hooks/useAsync';
import useAuth from '../hooks/useAuth';
import useDebounce from '../hooks/useDebounce';
import Button from '../components/Button';
import PageHeader, { PageBody } from '../components/PageHeader';
import Pagination, { rangeText } from '../components/Pagination';
import { Card, EmptyState, ErrorState, Spinner } from '../components/States';
import { useToast } from '../components/Toast';
import ItemFilters from '../components/inventory/ItemFilters';
import ItemTable from '../components/inventory/ItemTable';
import useItemActions from '../components/inventory/useItemActions';

const PAGE_SIZE = 10;
const FILTER_KEYS = ['search', 'categoryId', 'status'];

export default function Inventory() {
  // Filters live in the URL so a filtered view can be refreshed or linked (e.g. /inventory?status=LOW).
  const [params, setParams] = useSearchParams();
  const search = params.get('search') ?? '';
  const categoryId = params.get('categoryId') ?? '';
  const status = params.get('status') ?? '';
  const stockSort = params.get('stockSort') ?? ''; // '' | asc | desc
  const page = Number(params.get('page')) || 1;
  const debouncedSearch = useDebounce(search, 300);
  const toast = useToast();
  const { canEditInventory } = useAuth();

  const { data, loading, error, reload } = useAsync(
    () =>
      listItems({
        search: debouncedSearch.trim(),
        categoryId,
        status,
        sortBy: stockSort ? 'currentStock' : 'name',
        sortOrder: stockSort || 'asc',
        page,
        limit: PAGE_SIZE,
      }),
    [debouncedSearch, categoryId, status, stockSort, page],
  );
  const actions = useItemActions({ onChanged: reload });

  useEffect(() => {
    if (error) toast.error(error.message);
  }, [error, toast]);

  const update = (patch) => {
    const next = new URLSearchParams(params);
    Object.entries(patch).forEach(([k, v]) => (v ? next.set(k, String(v)) : next.delete(k)));
    if (!('page' in patch)) next.delete('page'); // any filter change goes back to page 1
    setParams(next, { replace: true });
  };
  const resetFilters = () => setParams({}, { replace: true });
  const filtered = FILTER_KEYS.some((k) => params.get(k));
  const total = data?.total;

  return (
    <>
      <PageHeader
        title="Inventory"
        subtitle={`${total == null ? '…' : total} ${filtered ? 'matching ' : ''}ingredient${total === 1 ? '' : 's'} · stock, reorder level and supplier`}
      />
      <PageBody>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <ItemFilters search={search} categoryId={categoryId} status={status} onChange={update} onReset={resetFilters} />
          {canEditInventory && (
            <Button icon="plus" onClick={actions.openAdd}>
              Add ingredient
            </Button>
          )}
        </div>

        <Card className="overflow-hidden">
          {!data && !error ? (
            <Spinner />
          ) : error ? (
            <ErrorState error={error} onRetry={reload} />
          ) : data.rows.length === 0 ? (
            filtered ? (
              <EmptyState
                icon="search"
                title="No ingredients match your filters"
                hint="Try another name, SKU or category, or reset the filters."
                action={
                  <Button variant="secondary" onClick={resetFilters}>
                    Reset filters
                  </Button>
                }
              />
            ) : (
              <EmptyState
                title="No ingredients yet"
                hint={canEditInventory ? 'Add your first ingredient to start tracking stock.' : 'The owner has not added any ingredients yet.'}
                action={
                  canEditInventory && (
                    <Button icon="plus" onClick={actions.openAdd}>
                      Add ingredient
                    </Button>
                  )
                }
              />
            )
          ) : (
            <>
              <div className={loading ? 'opacity-60 transition' : 'transition'}>
                <ItemTable
                  items={data.rows}
                  stockSort={stockSort}
                  onSortStock={(s) => update({ stockSort: s })}
                  onEdit={canEditInventory ? actions.openEdit : undefined}
                  onDelete={canEditInventory ? actions.openDelete : undefined}
                  onStock={canEditInventory ? (it) => actions.openStock(it, 'IN') : undefined}
                />
              </div>
              <Pagination summary={`${rangeText(data, 'ingredients')} · deleted items are hidden`} page={data.page} pages={data.pages} onPage={(p) => update({ page: p })} />
            </>
          )}
        </Card>
      </PageBody>
      {actions.dialogs}
    </>
  );
}
