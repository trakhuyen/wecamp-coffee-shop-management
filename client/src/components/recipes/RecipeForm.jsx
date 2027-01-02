import { useEffect, useState } from 'react';
import Modal from '../Modal';
import Button, { IconButton } from '../Button';
import FormField, { inputClass, selectClass } from '../FormField';

const emptyLine = () => ({ itemId: '', quantity: '' });

function toForm(recipe) {
  if (!recipe) return { name: '', description: '', imageUrl: '', lines: [emptyLine()] };
  return {
    name: recipe.name,
    description: recipe.description ?? '',
    imageUrl: recipe.imageUrl ?? '',
    // Name and unit are kept so a deleted ingredient can still be shown in its row.
    lines: recipe.lines.map((l) => ({ itemId: l.itemId, quantity: String(l.quantity), itemName: l.itemName, unit: l.unit })),
  };
}

/** `activeIds`: ids of ingredients that can be picked. Lines pointing elsewhere were deleted. */
export function validateRecipe(form, activeIds) {
  const errors = {};
  if (!form.name.trim()) errors.name = 'Name is required';
  const filled = form.lines.filter((l) => l.itemId || l.quantity !== '');
  if (filled.length === 0) errors.lines = 'Add at least one ingredient';
  else if (filled.some((l) => !l.itemId)) errors.lines = 'Pick an ingredient on every row';
  else if (activeIds && filled.some((l) => !activeIds.has(l.itemId))) {
    const names = filled.filter((l) => !activeIds.has(l.itemId)).map((l) => l.itemName ?? 'Unknown ingredient');
    errors.lines = `${names.join(', ')} ${names.length === 1 ? 'was' : 'were'} deleted from the inventory. Pick another ingredient or remove the row.`;
  }
  else if (filled.some((l) => !(Number(l.quantity) > 0))) errors.lines = 'Every quantity must be greater than 0';
  else if (filled.some((l) => !/^\d+(\.\d{1,3})?$/.test(String(l.quantity)))) errors.lines = 'Use at most 3 decimals';
  else if (new Set(filled.map((l) => l.itemId)).size !== filled.length) errors.lines = 'Each ingredient can appear only once';
  return errors;
}

/** Create / edit a recipe: name, description, photo path and ingredient lines (quantity per serving). */
export default function RecipeForm({ open, recipe, items, onClose, onSubmit }) {
  const [form, setForm] = useState(() => toForm(recipe));
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setForm(toForm(recipe));
      setErrors({});
    }
  }, [open, recipe]);

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));
  const setLine = (i, key, value) => setForm((f) => ({ ...f, lines: f.lines.map((l, j) => (j === i ? { ...l, [key]: value } : l)) }));
  const activeIds = new Set(items.map((it) => it.id));
  const isDeleted = (line) => Boolean(line.itemId) && !activeIds.has(line.itemId);
  const unitOf = (line) => items.find((it) => it.id === line.itemId)?.unit ?? line.unit ?? '';

  const submit = async (e) => {
    e.preventDefault();
    const nextErrors = validateRecipe(form, activeIds);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;
    setSaving(true);
    try {
      await onSubmit({ ...form, lines: form.lines.filter((l) => l.itemId) });
    } catch (err) {
      setErrors(err.fields ?? { form: err.message });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      size="lg"
      title={recipe ? `Edit ${recipe.name}` : 'New recipe'}
      subtitle="Quantities are per serving, in each ingredient's own unit."
      onClose={saving ? undefined : onClose}
      footer={
        <>
          <Button variant="link" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" form="recipe-form" loading={saving}>
            {recipe ? 'Save changes' : 'Create recipe'}
          </Button>
        </>
      }
    >
      <form id="recipe-form" onSubmit={submit} className="flex flex-col gap-4">
        <FormField id="recipe-name" label="Name" required error={errors.name}>
          <input id="recipe-name" value={form.name} maxLength={150} onChange={set('name')} className={inputClass(errors.name)} />
        </FormField>
        <FormField id="recipe-description" label="Description" error={errors.description}>
          <input id="recipe-description" value={form.description} maxLength={500} onChange={set('description')} className={inputClass(errors.description)} />
        </FormField>
        <FormField id="recipe-image" label="Photo path" hint="File in client/public/images/recipes/, e.g. /images/recipes/caffe-latte.jpg" error={errors.imageUrl}>
          <input id="recipe-image" value={form.imageUrl} maxLength={255} onChange={set('imageUrl')} className={inputClass(errors.imageUrl)} />
        </FormField>

        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1.5 text-sm font-medium text-ink-900">Ingredients per serving *</legend>
          {form.lines.map((line, i) => (
            <div key={i} className="flex items-center gap-2">
              <select
                aria-label={`Ingredient ${i + 1}`}
                value={line.itemId}
                onChange={(e) => setLine(i, 'itemId', e.target.value)}
                aria-invalid={isDeleted(line) || undefined}
                className={selectClass(isDeleted(line))}
              >
                <option value="">Choose ingredient…</option>
                {isDeleted(line) && (
                  <option value={line.itemId} disabled>
                    {line.itemName ?? 'Unknown ingredient'} (deleted)
                  </option>
                )}
                {items.map((it) => (
                  <option key={it.id} value={it.id}>
                    {it.name} ({it.unit})
                  </option>
                ))}
              </select>
              <input
                aria-label={`Quantity ${i + 1}`}
                type="number"
                min="0"
                step="0.001"
                value={line.quantity}
                onChange={(e) => setLine(i, 'quantity', e.target.value)}
                className={inputClass(false, 'w-28')}
              />
              <span className="w-12 text-xs text-ink-500">{unitOf(line)}</span>
              <IconButton
                icon="trash"
                label={`Remove ingredient ${i + 1}`}
                onClick={() => setForm((f) => ({ ...f, lines: f.lines.length > 1 ? f.lines.filter((_, j) => j !== i) : [emptyLine()] }))}
              />
            </div>
          ))}
          {errors.lines && <p className="text-xs text-out-fg">{errors.lines}</p>}
          <div>
            <Button variant="secondary" size="sm" icon="plus" onClick={() => setForm((f) => ({ ...f, lines: [...f.lines, emptyLine()] }))}>
              Add ingredient
            </Button>
          </div>
        </fieldset>

        {errors.form && (
          <p className="rounded-xl bg-out-bg px-3 py-2 text-xs text-out-fg" role="alert">
            {errors.form}
          </p>
        )}
      </form>
    </Modal>
  );
}
