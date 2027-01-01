// #7 Add / Edit item modal. Same form for both; Edit is prefilled and cannot change current stock.
// Dropdowns are loaded from GET /api/v1/categories, /units, /suppliers.
import { useEffect, useMemo, useState } from 'react';
import Modal from '../Modal';
import Button from '../Button';
import DraftBanner from '../DraftBanner';
import FormField, { inputClass, selectClass } from '../FormField';
import { getLookups } from '../../api/masterData';
import useFormDraft, { sanitizeSelectValue } from '../../hooks/useFormDraft';
import validateItem from './validateItem';

const EMPTY = { name: '', sku: '', categoryId: '', unitId: '', initialStock: '', reorderLevel: '', unitCost: '', defaultSupplierId: '' };

const toFormValues = (item) =>
  item
    ? {
        name: item.name ?? '',
        sku: item.sku ?? '',
        categoryId: item.categoryId ?? '',
        unitId: item.unitId ?? '',
        initialStock: String(item.currentStock ?? ''),
        reorderLevel: String(item.reorderLevel ?? ''),
        unitCost: item.unitCost ? String(item.unitCost) : '',
        defaultSupplierId: item.defaultSupplierId ?? '',
      }
    : EMPTY;

/** Builds the request body for POST / PUT /api/v1/items. */
function toBody(values, isEdit) {
  const body = {
    name: values.name.trim(),
    categoryId: values.categoryId,
    unitId: values.unitId,
    reorderLevel: Number(values.reorderLevel),
    unitCost: values.unitCost === '' ? 0 : Number(values.unitCost),
    defaultSupplierId: values.defaultSupplierId || null,
  };
  const sku = values.sku.trim().toUpperCase();
  if (sku) body.sku = sku; // omitted -> the server generates one
  if (!isEdit) body.initialStock = values.initialStock === '' ? 0 : Number(values.initialStock);
  return body;
}

/** onSubmit(body) must return a promise. An ApiError with .fields shows errors under the matching inputs. */
export default function ItemForm({ open, item, onClose, onSubmit }) {
  const isEdit = Boolean(item);
  const [values, setValues] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [touched, setTouched] = useState({});
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [lookups, setLookups] = useState({ categories: [], units: [], suppliers: [], loading: true, error: null });
  const initialValues = useMemo(() => toFormValues(item), [item]);
  const omitFields = useMemo(() => (isEdit ? ['initialStock'] : []), [isEdit]);

  const { isRestored, clearDraft, discardDraft } = useFormDraft({
    formType: 'item',
    id: item?.id ?? 'new',
    open,
    isReady: !lookups.loading,
    initialValues,
    values,
    setValues,
    omitFields,
    onReset: () => {
      setErrors({});
      setTouched({});
      setFormError('');
    },
  });

  useEffect(() => {
    if (!open) return;
    setErrors({});
    setTouched({});
    setFormError('');
    getLookups({ refresh: true })
      .then((lk) => setLookups({ ...lk, loading: false, error: null }))
      .catch((error) => setLookups({ categories: [], units: [], suppliers: [], loading: false, error }));
  }, [open, item]);

  // Clear restored dropdown IDs if the referenced record was deleted in another tab.
  useEffect(() => {
    if (!open || lookups.loading || lookups.error) return;
    setValues((current) => {
      const categoryId = sanitizeSelectValue(current.categoryId, lookups.categories, { loaded: true });
      const unitId = sanitizeSelectValue(current.unitId, lookups.units, { loaded: true });
      const defaultSupplierId = sanitizeSelectValue(current.defaultSupplierId, lookups.suppliers, { loaded: true });
      if (
        categoryId === current.categoryId &&
        unitId === current.unitId &&
        defaultSupplierId === current.defaultSupplierId
      ) {
        return current;
      }
      return { ...current, categoryId, unitId, defaultSupplierId };
    });
  }, [open, lookups, values.categoryId, values.unitId, values.defaultSupplierId]);

  const set = (field) => (e) => {
    const next = { ...values, [field]: e.target.value };
    setValues(next);
    if (touched[field]) setErrors(validateItem(next, { isEdit }));
  };
  const blur = (field) => () => {
    setTouched((t) => ({ ...t, [field]: true }));
    setErrors(validateItem(values, { isEdit }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const errs = validateItem(values, { isEdit });
    setErrors(errs);
    setTouched(Object.fromEntries(Object.keys(EMPTY).map((k) => [k, true])));
    if (Object.keys(errs).length) return;

    setSaving(true);
    setFormError('');
    try {
      await onSubmit(toBody(values, isEdit));
      clearDraft();
    } catch (err) {
      if (err.fields) {
        // API uses currentStock/initialStock interchangeably for the create form field.
        const fields = { ...err.fields };
        if (fields.currentStock && !fields.initialStock) fields.initialStock = fields.currentStock;
        setErrors(fields);
        setTouched((t) => ({ ...t, ...Object.fromEntries(Object.keys(fields).map((k) => [k, true])) }));
      }
      setFormError(err.code === 'DUPLICATE_SKU' ? 'This SKU is already used by another item.' : err.message || 'Something went wrong');
    } finally {
      setSaving(false);
    }
  };

  const showError = (name) => (touched[name] ? errors[name] : undefined);
  const field = (name) => ({ id: `item-${name}`, error: showError(name) });
  const inputProps = (name) => ({
    id: `item-${name}`,
    value: values[name],
    onChange: set(name),
    onBlur: blur(name),
    'aria-invalid': Boolean(showError(name)),
    'aria-describedby': showError(name) ? `item-${name}-error` : `item-${name}-hint`,
  });
  const unitCode = lookups.unit?.[values.unitId]?.code ?? '';

  const handleCancel = () => {
    clearDraft();
    onClose?.();
  };

  return (
    <Modal
      open={open}
      onClose={saving ? undefined : onClose}
      title={isEdit ? 'Edit ingredient' : 'Add ingredient'}
      subtitle={isEdit ? `Update details for ${item.name}. Stock changes go through Stock in / out.` : 'Fields marked * are required'}
      size="lg"
      footer={
        <>
          <Button variant="link" onClick={handleCancel} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" form="item-form" loading={saving} disabled={lookups.loading}>
            {isEdit ? 'Save changes' : 'Save ingredient'}
          </Button>
        </>
      }
    >
      <form id="item-form" onSubmit={handleSubmit} noValidate className="grid grid-cols-1 gap-x-5 gap-y-4 sm:grid-cols-2">
        <DraftBanner visible={isRestored} onDiscard={discardDraft} className="sm:col-span-2" />
        {(formError || lookups.error) && (
          <p className="rounded-xl bg-out-bg px-3.5 py-2.5 text-sm text-out-fg sm:col-span-2" role="alert">
            {formError || `Could not load categories, units and suppliers: ${lookups.error.message}`}
          </p>
        )}

        <FormField {...field('name')} label="Name" required hint="e.g. Arabica Beans">
          <input {...inputProps('name')} className={inputClass(showError('name'))} placeholder="Arabica Beans" maxLength={150} />
        </FormField>

        <FormField {...field('sku')} label="SKU" hint={isEdit ? 'Unique among active items' : 'Optional · generated if empty'}>
          <input {...inputProps('sku')} className={`${inputClass(showError('sku'))} uppercase`} placeholder="CF-ARA" maxLength={50} autoComplete="off" />
        </FormField>

        <FormField {...field('categoryId')} label="Category" required>
          <select {...inputProps('categoryId')} className={selectClass(showError('categoryId'))} disabled={lookups.loading}>
            <option value="">{lookups.loading ? 'Loading…' : 'Select category'}</option>
            {lookups.categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </FormField>

        <FormField {...field('unitId')} label="Unit" required>
          <select {...inputProps('unitId')} className={selectClass(showError('unitId'))} disabled={lookups.loading}>
            <option value="">{lookups.loading ? 'Loading…' : 'Select unit'}</option>
            {lookups.units.map((u) => (
              <option key={u.id} value={u.id}>
                {u.code}
                {u.name && u.name !== u.code ? ` · ${u.name}` : ''}
              </option>
            ))}
          </select>
        </FormField>

        <FormField
          {...field('initialStock')}
          label={isEdit ? 'Current stock' : `Initial stock${unitCode ? ` (${unitCode})` : ''}`}
          hint={isEdit ? 'Change stock with Stock in / out' : 'Saved as the first IN movement (INITIAL_STOCK)'}
        >
          <input
            {...inputProps('initialStock')}
            className={inputClass(showError('initialStock'))}
            type="number"
            min="0"
            step="any"
            placeholder="0"
            disabled={isEdit}
          />
        </FormField>

        <FormField {...field('reorderLevel')} label={`Reorder level${unitCode ? ` (${unitCode})` : ''}`} required hint="At or below this → Low stock alert">
          <input {...inputProps('reorderLevel')} className={inputClass(showError('reorderLevel'))} type="number" min="0" step="any" placeholder="3" />
        </FormField>

        <FormField {...field('defaultSupplierId')} label="Default supplier" hint="Optional">
          <select {...inputProps('defaultSupplierId')} className={selectClass(showError('defaultSupplierId'))} disabled={lookups.loading}>
            <option value="">No default supplier</option>
            {lookups.suppliers.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </FormField>

        <FormField {...field('unitCost')} label="Unit cost (₫)" hint="Optional · used for stock value">
          <input {...inputProps('unitCost')} className={inputClass(showError('unitCost'))} type="number" min="0" step="any" placeholder="320000" />
        </FormField>
      </form>
    </Modal>
  );
}
