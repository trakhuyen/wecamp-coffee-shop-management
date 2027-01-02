import Button, { IconButton } from '../Button';
import { Card } from '../States';
import { formatMoney, formatQty } from '../../utils/stock';
import RecipeImage from './RecipeImage';

/** One recipe tile: photo, ingredients per serving, cost and how many servings stock allows. */
export default function RecipeCard({ recipe, onPrepare, onEdit, onDelete }) {
  const blocked = recipe.maxServings === 0;
  const short = recipe.lines.filter((l) => !l.available || l.currentStock < l.quantity);

  return (
    <Card className="flex flex-col overflow-hidden">
      {/* key: a new path gets a fresh image, so a fixed path shows without reloading the page. */}
      <RecipeImage key={recipe.imageUrl} src={recipe.imageUrl} alt={recipe.name} className="h-40 w-full" />
      <div className="flex flex-1 flex-col gap-3 p-5">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h3 className="truncate text-base font-semibold text-ink-900">{recipe.name}</h3>
            {recipe.description && <p className="mt-0.5 line-clamp-2 text-xs text-ink-500">{recipe.description}</p>}
          </div>
          <div className="flex shrink-0">
            <IconButton icon="pencil" label={`Edit ${recipe.name}`} onClick={() => onEdit(recipe)} />
            <IconButton icon="trash" label={`Delete ${recipe.name}`} onClick={() => onDelete(recipe)} />
          </div>
        </div>

        <ul className="flex flex-col gap-1 text-sm">
          {recipe.lines.map((l) => {
            const low = !l.available || l.currentStock < l.quantity;
            return (
              <li key={l.itemId} className="flex justify-between gap-3">
                <span className={low ? 'text-out-fg' : 'text-ink-700'}>
                  {l.itemName}
                  {!l.available && ' (deleted)'}
                </span>
                <span className="shrink-0 tabular-nums text-ink-500">{formatQty(l.quantity, l.unit)}</span>
              </li>
            );
          })}
        </ul>

        <div className="mt-auto flex items-end justify-between gap-3 border-t border-cream-200 pt-3">
          <div>
            <p className={`text-sm font-semibold ${blocked ? 'text-out-fg' : 'text-ink-900'}`}>
              {blocked ? 'Cannot make now' : `Can make ${recipe.maxServings} serving${recipe.maxServings === 1 ? '' : 's'}`}
            </p>
            <p className="text-xs text-ink-500">
              {blocked && short.length > 0 ? `Short: ${short.map((l) => l.itemName).join(', ')}` : `Cost ${formatMoney(recipe.costPerServing)} / serving`}
            </p>
          </div>
          <Button size="sm" icon="cup" disabled={blocked} onClick={() => onPrepare(recipe)}>
            Prepare
          </Button>
        </div>
      </div>
    </Card>
  );
}
