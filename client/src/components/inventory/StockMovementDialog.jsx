// TEMPORARY: the real Stock IN / OUT / ADJUST dialog and page is issue #8 (Nghi).
// This minimal version only exists so the demo flow (stock out -> LOW alert -> stock in) works
// from the Inventory, Item detail and Dashboard pages. When #8 is merged, keep the same props
// (open, item, initialType, onClose, onSubmit) or swap the import in useItemActions.jsx.
import { useEffect, useState } from 'react';
import Modal from '../Modal';
import Button from '../Button';
import FormField, { inputClass, selectClass } from '../FormField';
import StatusBadge from '../StatusBadge';
import { MOVEMENT_LABEL, MOVEMENT_REASONS, MOVEMENT_TYPES, computeStatus, formatQty, reasonLabel } from '../../utils/stock';

export default function StockMovementDialog({ open, item, initialType = 'IN', onClose, onSubmit }) {
  const [type, setType] = useState(initialType);
  const [quantity, setQuantity] = useState('');
  const [reason, setReason] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setType(initialType);
      setQuantity('');
      setReason(MOVEMENT_REASONS[initialType][0]);
      setNote('');
      setError('');
    }
  }, [open, initialType]);

  if (!item) return null;
  const q = quantity === '' ? null : Number(quantity);
  // ADJUST = physical count: the number typed is the counted stock, not a change.
  const after = q == null || Number.isNaN(q) ? item.currentStock : type === 'ADJUST' ? q : type === 'OUT' ? item.currentStock - q : item.currentStock + q;
  const afterRounded = Math.round(after * 1000) / 1000;

  const submit = async (e) => {
    e.preventDefault();
    if (q == null || Number.isNaN(q) || (type === 'ADJUST' ? q < 0 : q <= 0)) {
      return setError(type === 'ADJUST' ? 'Enter the counted quantity (0 or more)' : 'Enter a quantity greater than 0');
    }
    if (type === 'ADJUST' && afterRounded === item.currentStock) return setError('Counted stock equals current stock; nothing to adjust.');
    if (afterRounded < 0) return setError(`Not enough stock: only ${formatQty(item.currentStock, item.unit)} left`);
    setSaving(true);
    setError('');
    try {
      await onSubmit({ itemId: item.id, type, quantity: q, actualCounted: q, reason, note });
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={saving ? undefined : onClose}
      title={`${MOVEMENT_LABEL[type]} · ${item.name}`}
      subtitle={`Current stock ${formatQty(item.currentStock, item.unit)} · reorder level ${formatQty(item.reorderLevel, item.unit)}`}
      footer={
        <>
          <Button variant="link" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" form="movement-form" loading={saving}>
            Save movement
          </Button>
        </>
      }
    >
      <form id="movement-form" onSubmit={submit} noValidate className="flex flex-col gap-4">
        <div className="grid grid-cols-3 gap-1 rounded-xl bg-cream-100 p-1" role="radiogroup" aria-label="Movement type">
          {MOVEMENT_TYPES.map((t) => (
            <button
              key={t}
              type="button"
              role="radio"
              aria-checked={type === t}
              onClick={() => {
                setType(t);
                setReason(MOVEMENT_REASONS[t][0]);
                setError('');
              }}
              className={`rounded-lg px-3 py-2 text-sm font-medium transition ${type === t ? 'bg-white text-brand-700 shadow-sm' : 'text-ink-500'}`}
            >
              {MOVEMENT_LABEL[t]}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormField
            id="mv-qty"
            label={type === 'ADJUST' ? `Counted stock (${item.unit})` : `Quantity (${item.unit})`}
            required
            hint={type === 'ADJUST' ? 'What you actually counted on the shelf' : undefined}
          >
            <input id="mv-qty" type="number" min="0" step="any" value={quantity} onChange={(e) => setQuantity(e.target.value)} className={inputClass(false)} />
          </FormField>
          <FormField id="mv-reason" label="Reason">
            <select id="mv-reason" value={reason} onChange={(e) => setReason(e.target.value)} className={selectClass(false)}>
              {MOVEMENT_REASONS[type].map((r) => (
                <option key={r} value={r}>
                  {reasonLabel(r)}
                </option>
              ))}
            </select>
          </FormField>
        </div>
        <FormField id="mv-note" label="Note">
          <input id="mv-note" value={note} onChange={(e) => setNote(e.target.value)} className={inputClass(false)} placeholder="Optional" />
        </FormField>
        <div className="flex items-center justify-between rounded-xl bg-cream-100 px-4 py-3 text-sm">
          <span className="text-ink-700">
            Stock after: <strong className={afterRounded < 0 ? 'text-out-fg' : 'text-ink-900'}>{formatQty(afterRounded, item.unit)}</strong>
          </span>
          {afterRounded >= 0 && <StatusBadge status={computeStatus(afterRounded, item.reorderLevel)} />}
        </div>
        {error && (
          <p className="text-sm text-out-fg" role="alert">
            {error}
          </p>
        )}
      </form>
    </Modal>
  );
}
