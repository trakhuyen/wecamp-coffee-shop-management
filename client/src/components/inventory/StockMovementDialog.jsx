// TEMPORARY: the real Stock IN / OUT / ADJUST dialog and page is issue #8 (Nghi).
// This minimal version only exists so the demo flow (stock out -> LOW alert -> stock in) works
// from the Inventory, Item detail and Dashboard pages. When #8 is merged, keep the same props
// (open, item, initialType, onClose, onSubmit) or swap the import in useItemActions.jsx.
import { useEffect, useState } from 'react';
import Modal from '../Modal';
import Button from '../Button';
import FormField, { inputClass, selectClass } from '../FormField';
import StatusBadge from '../StatusBadge';
import { getLookups } from '../../api/masterData';
import {
  MOVEMENT_LABEL,
  MOVEMENT_REASONS,
  MOVEMENT_TYPES,
  computeStatus,
  formatQty,
  reasonLabel,
} from '../../utils/stock';

function getSupplierId(supplier) {
  return supplier?.id ?? supplier?._id;
}

export default function StockMovementDialog({
  open,
  item,
  initialType = 'IN',
  onClose,
  onSubmit,
}) {
  const [type, setType] = useState(initialType);

  const [quantity, setQuantity] = useState('');
  const [actualCounted, setActualCounted] = useState('');

  const [reason, setReason] = useState('');
  const [note, setNote] = useState('');

  const [supplierId, setSupplierId] = useState('');
  const [unitCost, setUnitCost] = useState('');
  const [suppliers, setSuppliers] = useState([]);

  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open || !item) return;

    setType(initialType);

    setQuantity('');
    setActualCounted('');

    setReason(MOVEMENT_REASONS[initialType]?.[0] ?? '');
    setNote('');

    setSupplierId(
      item.supplierId !== undefined && item.supplierId !== null
        ? String(item.supplierId)
        : '',
    );

    setUnitCost(
      item.unitCost !== undefined && item.unitCost !== null
        ? String(item.unitCost)
        : '',
    );

    setError('');
  }, [open, item, initialType]);

  useEffect(() => {
    if (!open) return;

    let active = true;

    getLookups({ refresh: true })
      .then((lookups) => {
        if (active) {
          setSuppliers(lookups?.suppliers ?? []);
        }
      })
      .catch(() => {
        if (active) {
          setSuppliers([]);
        }
      });

    return () => {
      active = false;
    };
  }, [open]);

  if (!item) return null;

  const currentStock = Number(item.currentStock ?? 0);
  const reorderLevel = Number(item.reorderLevel ?? 0);

  const enteredValue =
    type === 'ADJUST' ? actualCounted : quantity;

  const enteredNumber =
    enteredValue === '' ? null : Number(enteredValue);

  let resultingStock = currentStock;
  let delta = 0;

  if (
    enteredNumber !== null &&
    !Number.isNaN(enteredNumber)
  ) {
    if (type === 'IN') {
      delta = enteredNumber;
      resultingStock = currentStock + enteredNumber;
    }

    if (type === 'OUT') {
      delta = -enteredNumber;
      resultingStock = currentStock - enteredNumber;
    }

    if (type === 'ADJUST') {
      resultingStock = enteredNumber;
      delta = enteredNumber - currentStock;
    }
  }

  resultingStock =
    Math.round(resultingStock * 1000) / 1000;

  delta =
    Math.round(delta * 1000) / 1000;

  const resultingStatus =
    resultingStock >= 0
      ? computeStatus(resultingStock, reorderLevel)
      : null;

  const handleTypeChange = (nextType) => {
    setType(nextType);

    setReason(
      MOVEMENT_REASONS[nextType]?.[0] ?? '',
    );

    setQuantity('');
    setActualCounted('');
    setError('');
  };

  const validate = () => {
    if (
      enteredNumber === null ||
      Number.isNaN(enteredNumber)
    ) {
      return type === 'ADJUST'
        ? 'Enter the actual counted stock.'
        : 'Enter a quantity.';
    }

    if (
      (type === 'IN' || type === 'OUT') &&
      enteredNumber <= 0
    ) {
      return 'Quantity must be greater than 0.';
    }

    if (
      type === 'OUT' &&
      resultingStock < 0
    ) {
      return `Not enough stock. Current stock is ${formatQty(
        currentStock,
        item.unit,
      )}.`;
    }

    if (type === 'ADJUST') {
      if (enteredNumber < 0) {
        return 'Actual counted stock cannot be negative.';
      }

      if (resultingStock === currentStock) {
        return 'Counted stock equals current stock; nothing to adjust.';
      }
    }

    if (
      type === 'IN' &&
      unitCost !== '' &&
      (
        Number.isNaN(Number(unitCost)) ||
        Number(unitCost) < 0
      )
    ) {
      return 'Unit cost must be 0 or greater.';
    }

    return '';
  };

  const submit = async (event) => {
    event.preventDefault();

    const validationError = validate();

    if (validationError) {
      setError(validationError);
      return;
    }

    setSaving(true);
    setError('');

    try {
      await onSubmit({
        itemId: item.id,
        type,

        quantity:
          type === 'ADJUST'
            ? undefined
            : Number(quantity),

        actualCounted:
          type === 'ADJUST'
            ? Number(actualCounted)
            : undefined,

        reason,

        note: note.trim(),

        supplierId:
          type === 'IN' && supplierId
            ? supplierId
            : undefined,

        unitCost:
          type === 'IN' && unitCost !== ''
            ? Number(unitCost)
            : undefined,
      });
    } catch (err) {
      if (err?.code === 'INSUFFICIENT_STOCK') {
        setError(
          `Not enough stock. Current stock is ${formatQty(
            currentStock,
            item.unit,
          )}.`,
        );
      } else if (err?.code === 'NO_STOCK_CHANGE') {
        setError(
          'Counted stock equals current stock; nothing to adjust.',
        );
      } else if (err?.fields) {
        const firstError =
          Object.values(err.fields)[0];

        setError(
          firstError ||
            err.message ||
            'Unable to save movement.',
        );
      } else {
        setError(
          err?.message ||
            'Unable to save movement.',
        );
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={saving ? undefined : onClose}
      title={`${MOVEMENT_LABEL[type]} · ${item.name}`}
      subtitle={`Current stock ${formatQty(
        currentStock,
        item.unit,
      )} · reorder level ${formatQty(
        reorderLevel,
        item.unit,
      )}`}
      footer={
        <>
          <Button
            variant="link"
            onClick={onClose}
            disabled={saving}
          >
            Cancel
          </Button>

          <Button
            type="submit"
            form="movement-form"
            loading={saving}
          >
            Save movement
          </Button>
        </>
      }
    >
      <form
        id="movement-form"
        onSubmit={submit}
        noValidate
        className="flex flex-col gap-4"
      >
        <div
          className="grid grid-cols-3 gap-1 rounded-xl bg-cream-100 p-1"
          role="radiogroup"
          aria-label="Movement type"
        >
          {MOVEMENT_TYPES.map((movementType) => (
            <button
              key={movementType}
              type="button"
              role="radio"
              aria-checked={type === movementType}
              onClick={() =>
                handleTypeChange(movementType)
              }
              className={`rounded-lg px-3 py-2 text-sm font-medium transition ${
                type === movementType
                  ? 'bg-white text-brand-700 shadow-sm'
                  : 'text-ink-500'
              }`}
            >
              {MOVEMENT_LABEL[movementType]}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {type === 'ADJUST' ? (
            <FormField
              id="mv-actual-counted"
              label={`Actual counted stock (${item.unit})`}
              required
              hint="What you actually counted on the shelf"
            >
              <input
                id="mv-actual-counted"
                type="number"
                min="0"
                step="any"
                value={actualCounted}
                onChange={(event) => {
                  setActualCounted(event.target.value);
                  setError('');
                }}
                className={inputClass(false)}
                placeholder="0"
              />
            </FormField>
          ) : (
            <FormField
              id="mv-quantity"
              label={`Quantity (${item.unit})`}
              required
            >
              <input
                id="mv-quantity"
                type="number"
                min="0"
                step="any"
                value={quantity}
                onChange={(event) => {
                  setQuantity(event.target.value);
                  setError('');
                }}
                className={inputClass(false)}
                placeholder="0"
              />
            </FormField>
          )}

          <FormField
            id="mv-reason"
            label="Reason"
            required
          >
            <select
              id="mv-reason"
              value={reason}
              onChange={(event) =>
                setReason(event.target.value)
              }
              className={selectClass(false)}
            >
              {MOVEMENT_REASONS[type].map(
                (movementReason) => (
                  <option
                    key={movementReason}
                    value={movementReason}
                  >
                    {reasonLabel(movementReason)}
                  </option>
                ),
              )}
            </select>
          </FormField>
        </div>

        {type === 'IN' && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField
              id="mv-supplier"
              label="Supplier"
              hint="Optional"
            >
              <select
                id="mv-supplier"
                value={supplierId}
                onChange={(event) =>
                  setSupplierId(event.target.value)
                }
                className={selectClass(false)}
              >
                <option value="">
                  No supplier selected
                </option>

                {suppliers.map((supplier) => {
                  const id =
                    getSupplierId(supplier);

                  if (
                    id === undefined ||
                    id === null
                  ) {
                    return null;
                  }

                  return (
                    <option
                      key={id}
                      value={String(id)}
                    >
                      {supplier.name}
                    </option>
                  );
                })}
              </select>
            </FormField>

            <FormField
              id="mv-unit-cost"
              label="Unit cost"
              hint="Optional"
            >
              <input
                id="mv-unit-cost"
                type="number"
                min="0"
                step="any"
                value={unitCost}
                onChange={(event) => {
                  setUnitCost(event.target.value);
                  setError('');
                }}
                className={inputClass(false)}
                placeholder="0"
              />
            </FormField>
          </div>
        )}

        <FormField
          id="mv-note"
          label="Note"
          hint="Optional"
        >
          <input
            id="mv-note"
            value={note}
            onChange={(event) =>
              setNote(event.target.value)
            }
            className={inputClass(false)}
            placeholder="Optional note"
          />
        </FormField>

        <div className="rounded-xl bg-cream-100 px-4 py-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-ink-500">
            Resulting stock preview
          </p>

          <div className="mt-3 flex items-center justify-between gap-4">
            <div className="space-y-1 text-sm">
              <p className="text-ink-700">
                Current:{' '}
                <strong className="text-ink-900">
                  {formatQty(
                    currentStock,
                    item.unit,
                  )}
                </strong>
              </p>

              <p className="text-ink-700">
                Change:{' '}
                <strong
                  className={
                    delta < 0
                      ? 'text-out-fg'
                      : 'text-ink-900'
                  }
                >
                  {delta > 0 ? '+' : ''}
                  {formatQty(
                    delta,
                    item.unit,
                  )}
                </strong>
              </p>

              <p className="text-ink-700">
                After:{' '}
                <strong
                  className={
                    resultingStock < 0
                      ? 'text-out-fg'
                      : 'text-ink-900'
                  }
                >
                  {formatQty(
                    resultingStock,
                    item.unit,
                  )}
                </strong>
              </p>
            </div>

            {resultingStock >= 0 && (
              <StatusBadge
                status={resultingStatus}
              />
            )}
          </div>

          {type === 'OUT' &&
            enteredNumber !== null &&
            !Number.isNaN(enteredNumber) &&
            resultingStock < 0 && (
              <p
                className="mt-3 text-sm font-semibold text-out-fg"
                role="alert"
              >
                Not enough stock. This transaction would
                make stock negative.
              </p>
            )}

          {type === 'ADJUST' &&
            enteredNumber !== null &&
            !Number.isNaN(enteredNumber) &&
            resultingStock === currentStock && (
              <p
                className="mt-3 text-sm font-semibold text-out-fg"
                role="alert"
              >
                No stock change detected.
              </p>
            )}
        </div>

        {error && (
          <p
            className="text-sm font-semibold text-out-fg"
            role="alert"
          >
            {error}
          </p>
        )}
      </form>
    </Modal>
  );
}