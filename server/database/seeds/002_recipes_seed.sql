-- FreshBrew stage 2 demo recipes. Run after 002_add_recipes.sql and 001_dev_seed.sql.
-- Quantities are per serving, in each ingredient's own unit (kg, L, bottle, bag, pcs).
-- Images live in client/public/images/recipes/.
-- Safe to run again: lines are added only for recipes this run inserts, so a recipe
-- edited in the app keeps its lines, and a name already taken just skips that recipe.

BEGIN;

WITH new_recipes AS (
  INSERT INTO recipes (id, name, description, image_url)
  VALUES
    ('16000000-0000-4000-8000-000000000301', 'Vietnamese Iced Milk Coffee', 'Robusta phin coffee with condensed milk over ice.', '/images/recipes/vietnamese-iced-milk-coffee.jpg'),
    ('16000000-0000-4000-8000-000000000302', 'Caffe Latte', 'Double espresso with steamed fresh milk.', '/images/recipes/caffe-latte.jpg'),
    ('16000000-0000-4000-8000-000000000303', 'Oat Milk Latte', 'Double espresso with steamed oat milk.', '/images/recipes/oat-milk-latte.jpg'),
    ('16000000-0000-4000-8000-000000000304', 'Caramel Macchiato', 'Vanilla milk, espresso and caramel drizzle.', '/images/recipes/caramel-macchiato.jpg'),
    ('16000000-0000-4000-8000-000000000305', 'Mocha', 'Espresso, chocolate sauce and steamed milk.', '/images/recipes/mocha.jpg'),
    ('16000000-0000-4000-8000-000000000306', 'Iced Matcha Latte', 'Whisked matcha with cold fresh milk.', '/images/recipes/iced-matcha-latte.jpg'),
    ('16000000-0000-4000-8000-000000000307', 'Earl Grey Milk Tea', 'Brewed Earl Grey with fresh and condensed milk.', '/images/recipes/earl-grey-milk-tea.jpg')
  ON CONFLICT DO NOTHING
  RETURNING id
)
INSERT INTO recipe_lines (recipe_id, item_id, quantity)
SELECT l.recipe_id::uuid, i.id, l.quantity
FROM (
  VALUES
    ('16000000-0000-4000-8000-000000000301', 'CF-ROB', 0.025),
    ('16000000-0000-4000-8000-000000000301', 'DA-CDM', 0.08),
    ('16000000-0000-4000-8000-000000000301', 'PK-C12', 1),
    ('16000000-0000-4000-8000-000000000302', 'CF-ARA', 0.018),
    ('16000000-0000-4000-8000-000000000302', 'DA-MLK', 0.2),
    ('16000000-0000-4000-8000-000000000302', 'PK-C12', 1),
    ('16000000-0000-4000-8000-000000000303', 'CF-ARA', 0.018),
    ('16000000-0000-4000-8000-000000000303', 'DA-OAT', 0.2),
    ('16000000-0000-4000-8000-000000000303', 'PK-C16', 1),
    ('16000000-0000-4000-8000-000000000304', 'CF-ARA', 0.018),
    ('16000000-0000-4000-8000-000000000304', 'DA-MLK', 0.2),
    ('16000000-0000-4000-8000-000000000304', 'SY-CAR', 0.03),
    ('16000000-0000-4000-8000-000000000304', 'SY-VAN', 0.02),
    ('16000000-0000-4000-8000-000000000304', 'PK-C16', 1),
    ('16000000-0000-4000-8000-000000000305', 'CF-ARA', 0.018),
    ('16000000-0000-4000-8000-000000000305', 'DA-MLK', 0.18),
    ('16000000-0000-4000-8000-000000000305', 'SY-CHO', 0.04),
    ('16000000-0000-4000-8000-000000000305', 'PK-C12', 1),
    ('16000000-0000-4000-8000-000000000306', 'TE-MAT', 0.004),
    ('16000000-0000-4000-8000-000000000306', 'DA-MLK', 0.2),
    ('16000000-0000-4000-8000-000000000306', 'PK-C16', 1),
    ('16000000-0000-4000-8000-000000000307', 'TE-EGR', 0.04),
    ('16000000-0000-4000-8000-000000000307', 'DA-MLK', 0.12),
    ('16000000-0000-4000-8000-000000000307', 'DA-CDM', 0.03),
    ('16000000-0000-4000-8000-000000000307', 'PK-C16', 1)
) AS l (recipe_id, sku, quantity)
JOIN new_recipes r ON r.id = l.recipe_id::uuid
JOIN inventory_items i ON i.sku = l.sku AND i.deleted_at IS NULL
ON CONFLICT (recipe_id, item_id) DO NOTHING;

COMMIT;
