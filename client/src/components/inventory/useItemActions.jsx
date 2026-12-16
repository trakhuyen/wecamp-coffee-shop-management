import { useState } from 'react';
import { createItem, deleteItem, updateItem } from '../../api/items';
import { createMovement } from '../../api/movements';
import { useToast } from '../Toast';
import { notifyStockChanged } from '../PageHeader';
import ConfirmDialog from '../ConfirmDialog';
import { formatQty } from '../../utils/stock';
import ItemForm from './ItemForm';
import StockMovementDialog from './StockMovementDialog';

/**
 * Shared add / edit / delete / stock dialogs for the Inventory page, Item detail page and Dashboard.
 * `onChanged` runs after any successful change so the caller can reload its data.
 */
export default function useItemActions({ onChanged, onDeleted } = {}) {
  const toast = useToast();
  const [formItem, setFormItem] = useState(undefined); // undefined = closed, null = add, object = edit
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [stock, setStock] = useState(null); // { item, type }
  const [deleting, setDeleting] = useState(false);

  const changed = () => {
    notifyStockChanged();
    onChanged?.();
  };

  const handleSave = async (body) => {
    const saved = formItem ? await updateItem(formItem.id, body) : await createItem(body);
    toast.success(formItem ? `Saved ${saved.name}` : `Added ${saved.name}`);
    setFormItem(undefined);
    changed();
  };

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await deleteItem(deleteTarget.id);
      toast.success(`Deleted ${deleteTarget.name}`);
      const removed = deleteTarget;
      setDeleteTarget(null);
      notifyStockChanged();
      if (onDeleted) onDeleted(removed);
      else onChanged?.();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setDeleting(false);
    }
  };

  const handleStock = async (input) => {
    const { item, stockStatus, alertTriggered } = await createMovement(input);
    const name = item?.name ?? stock.item.name;
    toast.success(item ? `${name}: now ${formatQty(item.currentStock, item.unit || stock.item.unit)}` : `Saved movement for ${name}`);
    if (alertTriggered) toast.error(`${name} is ${stockStatus === 'OUT' ? 'out of stock' : 'low on stock'} — time to restock`);
    setStock(null);
    changed();
  };

  const dialogs = (
    <>
      <ItemForm open={formItem !== undefined} item={formItem} onClose={() => setFormItem(undefined)} onSubmit={handleSave} />
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete ingredient?"
        message={deleteTarget ? `"${deleteTarget.name}" will be removed from the inventory list and alerts. Its stock history is kept.` : ''}
        loading={deleting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
      <StockMovementDialog open={Boolean(stock)} item={stock?.item} initialType={stock?.type} onClose={() => setStock(null)} onSubmit={handleStock} />
    </>
  );

  return {
    openAdd: () => setFormItem(null),
    openEdit: (item) => setFormItem(item),
    openDelete: (item) => setDeleteTarget(item),
    /** type: 'IN' | 'OUT' | 'ADJUST'. The dialog opens prefilled for this item. */
    openStock: (item, type = 'IN') => setStock({ item, type }),
    dialogs,
  };
}
