import { useEffect, useState } from 'react';
import Modal from '../Modal';
import Button from '../Button';
import FormField, { inputClass } from '../FormField';
import { formatQty } from '../../utils/stock';
import { planServings } from '../../api/recipes';

/** "Prepare N servings": previews the deduction per ingredient and blocks the submit when stock is short. */
export default function PrepareDialog({ recipe, onClose, onSubmit }) {
  const [servings, setServings] = useState('1');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setServings('1');
    setNote('');
    setError('');
  }, [recipe?.id]);

  if (!recipe) return null;
  const n = Number(servings);
  const validCount = Number.isInteger(n) && n >= 1 && n <= 1000;
  const plan = planServings(recipe, validCount ? n : 0);
  const allEnough = validCount && plan.every((p) => p.enough);

  const submit = async (e) => {
    e.preventDefault();
    if (!allEnough) return;
    setSaving(true);
    setError('');
    try {
      await onSubmit({ servings: n, note });
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open
      title={`Prepare ${recipe.name}`}
      subtitle="Deducts every ingredient at once. If one is short, nothing is deducted."
      onClose={saving ? undefined : onClose}
      footer={
        <>
          <Button variant="link" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" form="prepare-form" loading={saving} disabled={!allEnough}>
            Prepare {validCount ? n : ''}
          </Button>
        </>
      }
    >
      <form id="prepare-form" onSubmit={submit} className="flex flex-col gap-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-[140px_1fr]">
          <FormField id="servings" label="Servings" required error={!validCount ? 'Whole number from 1 to 1000' : undefined}>
            <input
              id="servings"
              type="number"
              min="1"
              max="1000"
              step="1"
              value={servings}
              onChange={(e) => setServings(e.target.value)}
              className={inputClass(!validCount)}
            />
          </FormField>
          <FormField id="prepare-note" label="Note" hint={`Saved on each movement as "${recipe.name} x ${validCount ? n : 'N'}"`}>
            <input id="prepare-note" value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Morning rush" className={inputClass(false)} />
          </FormField>
        </div>

        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-ink-500">
              <th className="pb-2 font-medium">Ingredient</th>
              <th className="pb-2 text-right font-medium">Use</th>
              <th className="pb-2 text-right font-medium">Stock after</th>
            </tr>
          </thead>
          <tbody>
            {plan.map((p) => (
              <tr key={p.itemId} className="border-t border-cream-200">
                <td className="py-2 text-ink-900">{p.itemName}</td>
                <td className="py-2 text-right tabular-nums text-ink-700">{formatQty(p.need, p.unit)}</td>
                <td className={`py-2 text-right tabular-nums ${p.enough ? 'text-ink-700' : 'font-semibold text-out-fg'}`}>
                  {p.available ? (p.enough ? formatQty(p.after, p.unit) : `short ${formatQty(-p.after, p.unit)}`) : 'deleted'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        {validCount && !allEnough && (
          <p className="rounded-xl bg-out-bg px-3 py-2 text-xs text-out-fg">
            Not enough stock. You can make at most {recipe.maxServings} serving{recipe.maxServings === 1 ? '' : 's'} right now.
          </p>
        )}
        {error && (
          <p className="rounded-xl bg-out-bg px-3 py-2 text-xs text-out-fg" role="alert">
            {error}
          </p>
        )}
      </form>
    </Modal>
  );
}
