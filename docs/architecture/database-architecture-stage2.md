# Stage 2 Database Architecture: POS Integration, Versioned BOM, and Shelf-Life Tracking

This document details the Stage 2 database expansion defined in `erd-scalability.dbml` (**12 tables total**). It explains how FreshBrew evolves the current **8-table runtime schema** on `main` (`001_init_core_schema.sql` + `002_add_recipes.sql`) to support **variant-level versioned recipes (Bill of Materials)**, **dual-unit conversions**, **idempotent POS stock deduction**, and **delivery expiry tracking** without breaking existing inventory or recipe preparation workflows.

> **Scope Note:** Runtime `main` currently executes `001_init_core_schema.sql` (6 core inventory tables) and `002_add_recipes.sql` (2 flat BOM tables: `recipes` and `recipe_lines`). Stage 2 is documented at the architecture and ERD level (`#57`) as migration `003_upgrade_pos_and_versioned_bom.sql`.

---

## 1. Current Baseline (`001` + `002`) vs. Stage 2 Target (`003`)

![FreshBrew Stage 2 Scalability ERD](../diagrams/images/erd/erd-scalability.png)

On `main`, `002_add_recipes.sql` (`#68`) already introduced flat `recipes` (`name`, `description`, `image_url`, `deleted_at`) and `recipe_lines` (`recipe_id`, `item_id`, `quantity`), powering manual batch deduction via `POST /api/v1/recipes/:id/prepare` (`movement_type = 'OUT'`, `reason = 'DAILY_USAGE'`).

Stage 2 (`003_upgrade_pos_and_versioned_bom.sql`) evolves those 8 tables into a **12-table architecture**:

| Group | Table | Transition in Stage 2 (`003`) |
| --- | --- | --- |
| **Core Unchanged (`001`)** | `users`, `categories`, `suppliers`, `units` | Retain exact `001` columns, soft-delete semantics (`suppliers.deleted_at`), and `ON DELETE RESTRICT` foreign keys. |
| **Core Precision Widening (`001` → `003`)** | `inventory_items` | Retains `unit_id` and `deleted_at`; widens `current_stock` and `reorder_level` from `NUMERIC(12, 3)` to `NUMERIC(14, 6)` for exact sub-gram deductions. |
| **Core Additive Ledger (`001` → `003`)** | `stock_movements` | Widens `quantity_delta`, `stock_before`, `stock_after` to `NUMERIC(14, 6)`; adds `RECIPE_DEDUCTION` reason and nullable `recipe_version_id`, `pos_order_deduction_id`, `expires_at`, and `audit_metadata` (`JSONB`). |
| **Stage 2 New (Unit Math)** | `unit_conversions` | Converts barista dosing units (`g`, `ml`) into warehouse storage units (`kg`, `L`) using `NUMERIC(12, 6)` multipliers. |
| **Stage 2 Evolved Catalog (`002` `recipes` → `003`)** | `products` | Replaces flat `recipes` header while preserving `name`, `description`, `image_url`, and `is_active = (deleted_at IS NULL)`. |
| **Stage 2 New (Sellable SKUs)** | `product_variants` | Specific size/temperature SKUs (*Standard*, *Medium 12oz*, *Large 16oz*), since ingredient quantities vary by variant rather than base product. |
| **Stage 2 New (Versioned BOM Header)** | `recipe_versions` | Immutable recipe revisions (`v1`, `v2`, ...) per variant so recipe edits never rewrite historical COGS or audit math. |
| **Stage 2 Altered In-Place (`002` → `003`)** | `recipe_lines` | **Altered via `ALTER TABLE`** (not re-created): keeps `item_id` and `idx_recipe_lines_item`, replaces `recipe_id` with `recipe_version_id`, adds `recipe_unit_id`, and widens `quantity` to `NUMERIC(14, 6)`. |
| **Stage 2 New (POS Idempotency)** | `pos_order_deductions` | Order-level idempotency header (`pos_order_id UNIQUE`) inserted first inside POS deduction transactions to prevent duplicate deductions across retries and recipe version changes. |

---

## 2. Stateful Migration Path (`002` → `003_upgrade_pos_and_versioned_bom.sql`)

Because `002_add_recipes.sql` already occupies migration number `002` and created `recipe_lines`, running a greenfield `CREATE TABLE recipe_lines` on `main` fails with `relation "recipe_lines" already exists`. Migration `003` upgrades live data atomically inside a single `BEGIN ... COMMIT` transaction:

1. **Create New Stage 2 Tables:** Create `unit_conversions`, `products`, `product_variants`, `recipe_versions`, and `pos_order_deductions`.
2. **Backfill Existing `002` Recipes into Version 1:**
   - Insert every row from `recipes` into `products` (preserving `id`, `name`, `description`, `image_url`, `created_at`, `updated_at`, and mapping `is_active = (deleted_at IS NULL)`).
   - Create one default `product_variants` row per product (`variant_name = 'Standard'`, generated unique `sku`, `base_price = 0`, `is_active = products.is_active`).
   - Create one `recipe_versions` row per variant with `version_number = 1`, `is_current = TRUE`, and `ingredients_snapshot` built from the existing `recipe_lines` joined with `inventory_items` and `units`.
3. **Evolve `recipe_lines` In-Place (`ALTER TABLE`):**
   - Preserve the existing `item_id` column name (matching `002_add_recipes.sql` and `stock_movements.item_id`) and `idx_recipe_lines_item`.
   - Add nullable `recipe_version_id` (`REFERENCES recipe_versions(id) ON DELETE RESTRICT`) and `recipe_unit_id` (`REFERENCES units(id) ON DELETE RESTRICT`).
   - Populate `recipe_version_id` from the migrated `v1` mapping and backfill `recipe_unit_id = inventory_items.unit_id` (because `002` recipes dosed directly in each item's warehouse unit).
   - Set `recipe_version_id` and `recipe_unit_id` to `NOT NULL`, widen `quantity` to `NUMERIC(14, 6)`, replace `uq_recipe_lines_item (recipe_id, item_id)` with `uq_recipe_lines_version_item (recipe_version_id, item_id)`, drop `recipe_id`, and `DROP TABLE recipes`.
4. **Widen Stock & Ledger Quantities (`NUMERIC(12, 3)` → `NUMERIC(14, 6)`):**
   - `ALTER TABLE` widens `inventory_items.current_stock`, `inventory_items.reorder_level`, and `stock_movements.quantity_delta`, `stock_before`, `stock_after` to `NUMERIC(14, 6)`. Because `server/src/config/db.js` parses PostgreSQL `NUMERIC` (`OID 1700`) via `parseFloat`, existing API JSON numbers remain clean (`1.5`, not `"1.500000"`).
5. **Coexistence of Manual Batch Prep and Automated POS Deduction:**
   - Manual barista prep (`POST /api/v1/recipes/:id/prepare`) continues recording `OUT` / `DAILY_USAGE` movements by resolving the variant's active `recipe_versions` (`is_current = TRUE`).
   - Automated POS webhook/receipt sales record `OUT` / `RECIPE_DEDUCTION` movements linked to both `pos_order_deduction_id` and `recipe_version_id`.

---

## 3. Core Stage 2 Mechanisms

### 3.1 Dual-Unit Dosing, `NUMERIC(14, 6)` Precision, and Underflow Protection
Warehouses receive and count inventory in bulk units (`kg` of espresso beans or cinnamon, `L` of milk or syrups), whereas baristas dose recipes in fine units (`18.5 g` of specialty espresso, `0.4 g` of cinnamon powder, `180 ml` of oat milk).

- **Why `NUMERIC(14, 6)` Instead of `NUMERIC(12, 3)`:**
  Under 3-decimal storage (`NUMERIC(12, 3)`), converting `0.4 g` of cinnamon to `kg` (`0.4 × 0.001 = 0.0004 kg`) rounds to `0.000`, tripping `CHECK (quantity_delta <> 0)` and rolling back the entire POS order. Slightly larger fine doses (`1.4 g = 0.0014 kg → 0.001 kg`, or `18.5 g = 0.0185 kg → 0.019 kg`) silently drift inventory balances over hundreds of cups. Widening quantity columns to `NUMERIC(14, 6)` stores exact micro-unit deductions (`0.000400 kg`, `0.018500 kg`) while allowing staff to keep natural warehouse units (`kg`, `L`).
- **Conversion Formula:**
  - **Identity Shortcut:** When `recipe_lines.recipe_unit_id = inventory_items.unit_id` (e.g., `1 pcs` cup from `pcs` in stock), `multiplier = 1`.
  - **Explicit Conversion Pair:** When units differ, the service looks up `(from_unit_id = recipe_unit_id, to_unit_id = inventory_items.unit_id)` in `unit_conversions`:

$$\text{deductedStockQty} = \text{round}_6(\text{cupsSold} \times \text{recipeLine.quantity} \times \text{multiplier})$$

- **Publish-Time Integrity & Underflow Guard:** Publishing a `recipe_version` validates inside `withTransaction` that every `recipe_line` either matches `inventory_items.unit_id` or has an active `unit_conversions` row, **and** satisfies `round_6(quantity * multiplier) > 0` (rejecting sub-microgram misconfigurations upfront with `422 RECIPE_PRECISION_UNDERFLOW` so checkout transactions never hit `quantity_delta = 0`).

### 3.2 Immutable Variant-Level Recipe Versioning & Soft-Delete Protection
Coffee shops frequently tune formulas (e.g., reducing vanilla syrup from `25 ml` to `20 ml`). Overwriting `recipe_lines` in place would corrupt historical audit answers (*"Why did we consume 5 L of syrup last week?"*).

1. **Append-Only Versions:** Updating a variant's formula never runs `UPDATE` on `recipe_lines`. Inside `withTransaction`:
   - The current active version for `variant_id` flips to `is_current = FALSE`.
   - A new `recipe_versions` row inserts with `version_number = prev + 1` and `is_current = TRUE`.
   - Its `recipe_lines` are inserted once and treated as immutable thereafter.
2. **Single Active Version Guarantee:** A partial unique index enforces at most one active formula per variant:
   ```sql
   CREATE UNIQUE INDEX idx_recipe_versions_current
     ON recipe_versions (variant_id)
     WHERE is_current = TRUE;
   ```
3. **Complementary Role of `recipe_lines` vs. `ingredients_snapshot` (`JSONB`):**
   - **`recipe_lines` (Relational):** Powers live stock deduction, database hard-delete protection (`ON DELETE RESTRICT` on `item_id` blocks physical `DELETE FROM inventory_items`), reverse impact lookups (*"Which drinks use Oat Milk?"* via `idx_recipe_lines_item`), and live cost rollups using current `inventory_items.unit_cost`.
   - **Service-Level Archive Guard (Soft-Delete Protection):** Because archiving an ingredient runs `UPDATE inventory_items SET deleted_at = NOW()` rather than SQL `DELETE`, `ON DELETE RESTRICT` alone does **not** block archiving. Before soft-deleting an item, `item.service.js` locks the item row and checks `recipe_lines JOIN recipe_versions` (via `idx_recipe_lines_item`): if any active version (`is_current = TRUE` on an active variant) references `item_id`, archiving is rejected with `409 INGREDIENT_IN_ACTIVE_RECIPE`. Historical versions (`is_current = FALSE`) do not block retiring seasonal ingredients.
   - **`ingredients_snapshot` (Frozen JSONB):** Captures exact ingredient names, SKUs, dosing units, and `unit_cost` at publish time for instant historical COGS comparisons without multi-table temporal joins.

---

## 4. Automated POS Stock Deduction Transaction (`RECIPE_DEDUCTION`)

When a POS receipt completes (for example, *2x Medium Oat Milk Latte* + *1x Large Americano*), multiple drinks often consume overlapping ingredients (such as *Espresso Beans*).

### 4.1 Two-Tier Aggregation: Item-Level Locking vs. `(item_id, recipe_version_id)` Ledger Rows
Each `stock_movements` row carries a single `recipe_version_id` (`NOT NULL` when `reason = 'RECIPE_DEDUCTION'`). If an order contains *1x Latte* (`rv_latte_v1`: `0.018000 kg` espresso) and *1x Americano* (`rv_amer_v1`: `0.036000 kg` espresso), merging espresso into one ledger row (`-0.054000 kg`) would make `recipe_version_id` ambiguous and distort per-drink COGS attribution.

Stage 2 resolves both deadlock safety and ledger attribution via **two-tier aggregation** inside `withTransaction`:

1. **Tier 1 — Aggregate by `item_id` (Locking, Stock Check & `inventory_items` Update):**
   - Sum required base-unit quantities per unique `item_id` across the entire order (`espresso = 0.054000 kg`).
   - Sort `item_id` ascending and acquire pessimistic row locks in one deterministic query:
     ```sql
     SELECT *
     FROM inventory_items
     WHERE id = ANY($1::uuid[]) AND deleted_at IS NULL
     ORDER BY id ASC
     FOR UPDATE;
     ```
   - Verify no item is missing/archived and every item satisfies `current_stock >= total_required_for_item`; otherwise `ROLLBACK` (`400 INSUFFICIENT_STOCK` or `422 RECIPE_CONFIG_ERROR`).
   - Execute `UPDATE inventory_items SET current_stock = current_stock - total_required_for_item, updated_at = NOW()` once per locked `item_id` (e.g., espresso `1.000000` → `0.946000`).
2. **Tier 2 — Aggregate by `(item_id, recipe_version_id)` (Chained `stock_movements` Inserts):**
   - Group order lines by `(item_id, recipe_version_id)` ordered deterministically (`item_id ASC, recipe_version_id ASC`). Identical variants in the same order (*2x Medium Latte*) merge into one pair (`cups_sold: 2`), whereas distinct drink recipes sharing an ingredient stay separate pairs.
   - For each `item_id`, initialize `runningStock = lockedItem.current_stock` (`1.000000`) and step sequentially through its `(item_id, recipe_version_id)` pairs so each row's `stock_before` equals the preceding row's `stock_after`:
     - Row 1 `(espresso, rv_latte_v1)`: `stock_before = 1.000000`, `quantity_delta = -0.018000`, `stock_after = 0.982000`.
     - Row 2 `(espresso, rv_amer_v1)`: `stock_before = 0.982000`, `quantity_delta = -0.036000`, `stock_after = 0.946000`.
   - Every ledger row satisfies `stock_after = stock_before + quantity_delta`, the final `stock_after` matches `inventory_items.current_stock` (`0.946000`), and each deduction points to its exact `recipe_version_id`.

### 4.2 End-to-End Deduction Sequence

```mermaid
sequenceDiagram
    participant POS as POS / Order Service
    participant C as pg PoolClient
    participant DB as PostgreSQL 16

    POS->>C: BEGIN
    C->>DB: INSERT INTO pos_order_deductions (pos_order_id, ...) ON CONFLICT (pos_order_id) DO NOTHING RETURNING id
    alt Duplicate retry (0 rows returned after concurrent/prior commit)
        POS->>C: ROLLBACK (return 200 idempotent already-processed response)
    else First-time processing (pos_order_deduction_id acquired)
        C->>DB: Load active recipe_versions (is_current = TRUE) + recipe_lines + unit_conversions
        Note over POS: Convert to base units (round_6): Tier 1 totals per item_id & Tier 2 totals per (item_id, recipe_version_id)
        C->>DB: SELECT * FROM inventory_items WHERE id = ANY($1) AND deleted_at IS NULL ORDER BY id ASC FOR UPDATE
        DB-->>POS: All affected ingredient rows locked in UUID order
        alt Missing conversion, archived item, or any item has current_stock < tier1_total
            POS->>C: ROLLBACK (400 INSUFFICIENT_STOCK or 422 RECIPE_CONFIG_ERROR)
        else All ingredients sufficient
            C->>DB: UPDATE inventory_items SET current_stock = current_stock - tier1_total, updated_at = NOW()
            C->>DB: INSERT chained stock_movements per (item_id, recipe_version_id) linked to pos_order_deduction_id
            POS->>C: COMMIT
        end
    end
    POS->>C: client.release()
```

### 4.3 Order-Level Idempotency Against Concurrent POS Retries (`pos_order_deductions`)
Relying only on an initial `SELECT` check plus a unique index on `stock_movements (item_id, pos_order_id, recipe_version_id)` leaves a concurrency hole under `READ COMMITTED`: if receipt `A1` is sent twice simultaneously while an owner publishes a recipe update from `v1` to `v2`, both transactions pass the initial read check and insert distinct `(espresso, 'A1', v1)` and `(espresso, 'A1', v2)` tuples—deducting stock twice.

Stage 2 eliminates this race condition at the order header level:
1. **First-Statement Serialization (`pos_order_deductions`):** The very first statement after `BEGIN` executes `INSERT INTO pos_order_deductions (pos_order_id, created_by, order_payload) VALUES ($1, $2, $3) ON CONFLICT (pos_order_id) DO NOTHING RETURNING id`. PostgreSQL places an exclusive B-Tree index lock on `pos_order_id` immediately—blocking any concurrent retry *before* it reads `recipe_versions` or touches `inventory_items`.
   - If Transaction 1 commits, Transaction 2 unblocks, receives `0 rows` from `RETURNING id`, rolls back its empty transaction, and returns an idempotent response—even if `recipe_versions` flipped from `v1` to `v2` or changed ingredients mid-flight.
   - If Transaction 1 rolls back (e.g., `INSUFFICIENT_STOCK`), the index lock releases so a subsequent retry can legitimately execute.
2. **Defense-in-Depth Ledger Index:** Every `RECIPE_DEDUCTION` movement references `pos_order_deduction_id` (`NOT NULL`) and enforces `idx_movements_pos_deduction_uq` (`UNIQUE (pos_order_deduction_id, item_id, recipe_version_id) WHERE reason = 'RECIPE_DEDUCTION'`), guaranteeing at most one ledger entry per `(item_id, recipe_version_id)` pair within any processed POS receipt.

---

## 5. Shelf-Life and Expiry Tracking Design

Coffee shop perishables (fresh milk, cream, syrups) require shelf-life visibility alongside low-stock thresholds:

1. **Lightweight Delivery Expiry (`stock_movements.expires_at`):**
   - `stock_movements` adds an optional `expires_at TIMESTAMPTZ` column populated on `IN` (`DELIVERY`) movements (paired with optional `batch_code` in `audit_metadata`).
   - Enables upcoming-expiry dashboard queries (*"Deliveries expiring within 72 hours"*) without forcing baristas to scan lot barcodes on fast-paced POS drink sales.
2. **Future Lot-Level Balance Extension (If Strict FEFO Is Required):**
   - If multi-warehouse or strict per-batch remaining balance (`First-Expired, First-Out`) becomes mandatory in Stage 3, an `inventory_batches (id, item_id, movement_in_id, expires_at, remaining_quantity)` table attaches directly to `inventory_items` and `stock_movements` without altering Stage 1 or Stage 2 contracts.

---

## 6. Stage 2 Constraints Summary

| Table | Key Constraint / Index | Purpose |
| --- | --- | --- |
| `inventory_items` | `NUMERIC(14, 6)` on `current_stock`, `reorder_level`; `CHECK (current_stock >= 0)` | Preserves exact sub-gram POS deductions (`0.4 g = 0.000400 kg`) while blocking negative stock. |
| `unit_conversions` | `UNIQUE (from_unit_id, to_unit_id)`, `CHECK (from_unit_id <> to_unit_id)`, `CHECK (multiplier > 0)` | Prevents duplicate pairs, circular self-conversions, or zero/negative multipliers. |
| `product_variants` | `UNIQUE (sku)`, `CHECK (base_price >= 0)` | Guarantees unique POS variant SKUs and non-negative menu pricing. |
| `recipe_versions` | `UNIQUE (variant_id, version_number)`, Partial `UNIQUE (variant_id) WHERE is_current = TRUE` | Guarantees monotonic version numbers and strictly one active formula per drink variant. |
| `recipe_lines` | `UNIQUE (recipe_version_id, item_id)`, `CHECK (quantity > 0)`, `idx_recipe_lines_item` | Preserves `002` `item_id` naming, blocks duplicate ingredients in one version, and accelerates active-recipe archive checks. |
| `pos_order_deductions` | `UNIQUE (pos_order_id)` | Serializes concurrent POS receipt retries at transaction start regardless of recipe version flips. |
| `stock_movements` | `CHECK (reason <> 'RECIPE_DEDUCTION' OR (movement_type = 'OUT' AND recipe_version_id IS NOT NULL AND pos_order_deduction_id IS NOT NULL))`, Partial `UNIQUE (pos_order_deduction_id, item_id, recipe_version_id) WHERE reason = 'RECIPE_DEDUCTION'` | Ensures every automated POS deduction links to an immutable `recipe_version_id` and `pos_order_deductions` header with at most one row per `(item_id, recipe_version_id)` pair. |

---

## 7. Mentor Q&A Reference (Stage 2 Defense)

| Question | Answer |
| --- | --- |
| **How do you migrate existing `002` recipes without breaking data?** | Migration `003` runs atomically: backfills each `recipes` row into `products` + a `'Standard'` `product_variants` row + `recipe_versions` (`v1`, `is_current = TRUE`), then uses `ALTER TABLE recipe_lines` (keeping `item_id`) to attach `recipe_version_id` and `recipe_unit_id` before dropping `recipes`. |
| **Why link recipes to `product_variants` instead of `products`?** | A *Medium 12oz Latte* (`18 g` coffee, `180 ml` milk, `12oz` cup) and a *Large 16oz Latte* (`36 g` coffee, `240 ml` milk, `16oz` cup) consume different quantities and cup SKUs. Variant-level BOMs model real café portioning accurately. |
| **How do you handle sub-gram doses like `0.4 g` cinnamon when stock is in `kg`?** | Quantity columns widen from `NUMERIC(12, 3)` to `NUMERIC(14, 6)`, recording `0.4 g × 0.001 = 0.000400 kg` without rounding to `0.000` or drifting over time, backed by a publish-time guard (`round_6(quantity * multiplier) > 0`). |
| **How do you prevent both deadlocks and ambiguous `recipe_version_id` when one order has multiple drinks sharing espresso?** | Tier 1 sums espresso per `item_id` and locks `inventory_items` in `ORDER BY id ASC FOR UPDATE` to prevent deadlocks; Tier 2 writes chained `stock_movements` rows per `(item_id, recipe_version_id)` where each row's `stock_before` equals the prior row's `stock_after`. |
| **What if a POS retry arrives right as the owner updates a recipe from `v1` to `v2`?** | The transaction's first SQL statement inserts `pos_order_id` into `pos_order_deductions` (`UNIQUE`, `ON CONFLICT DO NOTHING`). The retry blocks on that unique key and exits idempotently without deducting stock a second time. |
