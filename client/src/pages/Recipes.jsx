// Recipes (stage 2, #69): see how many servings stock allows and prepare a drink in one step.
import { useState } from 'react';
import PageHeader, { PageBody, notifyStockChanged } from '../components/PageHeader';
import Button from '../components/Button';
import ConfirmDialog from '../components/ConfirmDialog';
import { EmptyState, ErrorState, Spinner } from '../components/States';
import { useToast } from '../components/Toast';
import RecipeCard from '../components/recipes/RecipeCard';
import RecipeForm from '../components/recipes/RecipeForm';
import PrepareDialog from '../components/recipes/PrepareDialog';
import useAsync from '../hooks/useAsync';
import { createRecipe, deleteRecipe, listRecipes, prepareRecipe, updateRecipe } from '../api/recipes';
import { listItems } from '../api/items';
import { MAX_LIST_LIMIT } from '../api/client';

export default function Recipes() {
  const toast = useToast();
  const recipes = useAsync(() => listRecipes(), []);
  const [items, setItems] = useState(null);
  const [editing, setEditing] = useState(undefined); // undefined: closed, null: new, recipe: edit
  const [preparing, setPreparing] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [deletingBusy, setDeletingBusy] = useState(false);

  // Ingredients are loaded each time the form opens, so one deleted in Inventory is not offered.
  const openForm = async (recipe) => {
    try {
      const page = await listItems({ limit: MAX_LIST_LIMIT, sortBy: 'name' });
      setItems(page.rows);
    } catch (err) {
      toast.error(err.message);
      return;
    }
    setEditing(recipe);
  };

  const save = async (form) => {
    const saved = editing ? await updateRecipe(editing.id, form) : await createRecipe(form);
    toast.success(editing ? `Saved ${saved.name}` : `Created ${saved.name}`);
    setEditing(undefined);
    recipes.reload();
  };

  const prepare = async (input) => {
    let result;
    try {
      result = await prepareRecipe(preparing.id, input);
    } catch (err) {
      // Stock may have changed since the dialog opened: show the latest numbers next to the error.
      const fresh = await recipes.reload();
      const current = fresh?.find((r) => r.id === preparing.id);
      if (current) setPreparing(current);
      throw err;
    }
    setPreparing(null);
    toast.success(`Prepared ${result.servings} x ${result.recipe.name}`);
    if (result.alertTriggered) {
      toast.error(`Low stock: ${result.alerts.map((a) => a.itemName).join(', ')}`);
    }
    notifyStockChanged();
    recipes.reload();
  };

  const remove = async () => {
    setDeletingBusy(true);
    try {
      await deleteRecipe(deleting.id);
      toast.success(`Deleted ${deleting.name}`);
      setDeleting(null);
      recipes.reload();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setDeletingBusy(false);
    }
  };

  const rows = recipes.data ?? [];
  const ready = rows.filter((r) => r.maxServings > 0).length;

  return (
    <>
      <PageHeader title="Recipes" subtitle="Prepare a drink and deduct every ingredient at once" />
      <PageBody>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-ink-500">
            {recipes.data ? `${ready} of ${rows.length} recipes can be made with current stock` : ' '}
          </p>
          <Button icon="plus" onClick={() => openForm(null)}>
            New recipe
          </Button>
        </div>

        {recipes.loading && !recipes.data && <Spinner />}
        {recipes.error && <ErrorState error={recipes.error} onRetry={recipes.reload} />}
        {recipes.data && rows.length === 0 && (
          <EmptyState icon="cup" title="No recipes yet" hint="Add a recipe to deduct all its ingredients with one click." />
        )}
        {rows.length > 0 && (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {rows.map((r) => (
              <RecipeCard key={r.id} recipe={r} onPrepare={setPreparing} onEdit={openForm} onDelete={setDeleting} />
            ))}
          </div>
        )}
      </PageBody>

      <RecipeForm open={editing !== undefined} recipe={editing ?? null} items={items ?? []} onClose={() => setEditing(undefined)} onSubmit={save} />
      <PrepareDialog recipe={preparing} onClose={() => setPreparing(null)} onSubmit={prepare} />
      <ConfirmDialog
        open={Boolean(deleting)}
        title={`Delete ${deleting?.name ?? ''}?`}
        message="The recipe is hidden. Movements already recorded stay in History."
        loading={deletingBusy}
        onConfirm={remove}
        onCancel={() => setDeleting(null)}
      />
    </>
  );
}
