# Stage 2 Database Architecture: POS Integration, Versioned BOM, and Shelf-Life Tracking

This document details the Stage 2 database expansion defined in `erd-scalability.dbml` (11 tables total). It explains how FreshBrew extends the 6-table Phase 1 core inventory schema to support **variant-level recipes (Bill of Materials)**, **unit conversions**, **automated POS stock deduction**, and **delivery expiry tracking** without breaking existing Phase 1 APIs or SQL queries.

> **Scope Note:** Stage 2 is documented at the architecture and ERD level for system scalability validation (`#57`). Phase 1 runtime migrations remain strictly scoped to the 6 core tables (`001_init_core_schema.sql`).

---

## 1. Stage 2 Expansion Overview

![FreshBrew Stage 2 Scalability ERD](../diagrams/images/erd/erd-scalability.png)

Stage 2 keeps all 6 Phase 1 core tables intact and introduces **5 new domain tables** plus **3 additive nullable columns** on `stock_movements`:

| Group | Table | Role in Stage 2 |
| --- | --- | --- |
| **Phase 1 Core (Unchanged Contracts)** | `users`, `categories`, `suppliers`, `units`, `inventory_items` | Retain exact Phase 1 column names (`inventory_items.unit_id`, `suppliers.deleted_at`, `inventory_items.deleted_at`) so zero Phase 1 queries break. |
| **Phase 1 Core (Additive Extension)** | `stock_movements` | Keeps `note` and all 6 Phase 1 reasons; adds `RECIPE_DEDUCTION` reason and nullable `recipe_version_id`, `expires_at`, and `audit_metadata` (`JSONB`). |
| **Stage 2 New (Unit Math)** | `unit_conversions` | Converts barista dosing units (`g`, `ml`) into warehouse storage units (`kg`, `L`) using exact `NUMERIC(12, 6)` multipliers. |
| **Stage 2 New (Menu Catalog)** | `products` | High-level menu items sold on POS (for example, *Oat Milk Latte*). |
| **Stage 2 New (Sellable SKUs)** | `product_variants` | Specific size/temperature SKUs (*Medium 12oz*, *Large 16oz*), since ingredient quantities vary by variant rather than base product. |
| **Stage 2 New (Versioned BOM Header)** | `recipe_versions` | Immutable recipe revisions (`v1`, `v2`, ...) per variant so recipe edits never rewrite historical COGS or audit math. |
| **Stage 2 New (BOM Ingredients)** | `recipe_lines` | Normalized ingredient quantities (`inventory_item_id`, `recipe_unit_id`, `quantity`) belonging to a specific `recipe_version_id`. |

---

## 2. Backward-Compatibility Guardrails (Phase 1 → Stage 2)

To ensure Stage 2 can be applied as an additive migration (`002_add_pos_and_bom.sql`) with zero downtime or refactoring of Phase 1 modules:

1. **Preserved Column Names:** `inventory_items.unit_id` remains the base warehouse unit column rather than renaming to `stock_unit_id`, preserving compatibility with `item.repository.js` and `movement.repository.js`.
2. **Preserved Soft Deletes and Notes:** `suppliers.deleted_at` and `stock_movements.note` remain intact alongside the new `audit_metadata` `JSONB` column.
3. **Additive `reason` Domain:** `chk_movements_reason` expands from the 6 Phase 1 reasons (`DELIVERY`, `DAILY_USAGE`, `WASTE`, `SPOILAGE`, `CORRECTION`, `INITIAL_STOCK`) to include `RECIPE_DEDUCTION`.
4. **Separate Menu vs. Warehouse Categories:** `products.category` stores menu groupings (*Espresso Based*, *Tea*) separately from `categories` (*Dairy*, *Coffee Beans*, *Packaging*), keeping raw-material taxonomy decoupled from customer-facing POS menus.

---

## 3. Core Stage 2 Mechanisms

### 3.1 Dual-Unit Dosing and Storage (`unit_conversions`)
Warehouses stock bulk units (`kg` of espresso beans, `L` of oat milk), whereas baristas dose recipes in fine units (`18 g` of espresso, `180 ml` of oat milk).
- **Identity Shortcut:** When `recipe_lines.recipe_unit_id = inventory_items.unit_id` (for example, `1 pcs` paper cup deducted from `pcs` in stock), the conversion multiplier is implicitly `1`.
- **Explicit Conversion Pair:** When units differ, the service looks up `(from_unit_id = recipe_unit_id, to_unit_id = inventory_items.unit_id)` in `unit_conversions`:
  $$\text{deductedStockQty} = \text{round}_3(\text{cupsSold} \times \text{recipeLine.quantity} \times \text{multiplier})$$
- **Integrity Rule:** Publishing a recipe version validates inside the transaction that every `recipe_line` either matches the item's `unit_id` or has a valid `unit_conversions` row (`multiplier > 0`, `from_unit_id <> to_unit_id`).

### 3.2 Immutable Variant-Level Recipe Versioning (`recipe_versions` + `recipe_lines`)
Coffee shops frequently tune recipes (for example, reducing syrup from `25 ml` to `20 ml`). Overwriting a recipe in place would corrupt historical audit answers ("Why did we consume 5 L of syrup last week?").

1. **Append-Only Versions:** Updating a variant's formula does **not** run `UPDATE` on `recipe_lines`. Inside `withTransaction`:
   - The current active version for `variant_id` is flipped to `is_current = FALSE`.
   - A new `recipe_versions` row is inserted with `version_number = prev + 1` and `is_current = TRUE`.
   - Its `recipe_lines` are inserted once and treated as immutable thereafter.
2. **Single Active Version Guarantee:** A partial unique index enforces at most one active recipe per variant at the PostgreSQL level:
   ```sql
   CREATE UNIQUE INDEX idx_recipe_versions_current
     ON recipe_versions (variant_id)
     WHERE is_current = TRUE;
   ```
3. **Why Both `recipe_lines` and `ingredients_snapshot` (`JSONB`) Exist:**
   - **`recipe_lines` (Relational):** Powers live stock deduction, foreign-key protection (`ON DELETE RESTRICT` blocks archiving/deleting an ingredient still used in an active recipe without warning), reverse impact queries (*"Which drinks use Oat Milk?"* via `idx_recipe_lines_item`), and live recipe cost rollups using current `inventory_items.unit_cost`.
   - **`ingredients_snapshot` (Frozen JSONB):** Captures the exact ingredient names, SKU codes, dosing units, and `unit_cost` at the moment the version was published—allowing instant historical recipe vs. COGS comparisons without multi-table historical reconstruction.

---

## 4. Automated POS Stock Deduction Transaction (`RECIPE_DEDUCTION`)

When a POS order completes (for example, *2x Medium Oat Milk Latte* + *1x Large Americano*), multiple drinks often share common ingredients (such as *Espresso Beans* and *12oz Cups*).

### 4.1 Deadlock Prevention via Deterministic Lock Ordering
If two concurrent POS orders lock shared ingredients in different sequences (`Order A` locks *Espresso → Milk*; `Order B` locks *Milk → Espresso*), PostgreSQL will deadlock. Stage 2 prevents deadlocks by:
1. Resolving `is_current = TRUE` `recipe_versions` and `recipe_lines` for all variants in the order.
2. Converting all line quantities to each ingredient's base `unit_id` and **aggregating total required deduction per `inventory_item_id`**.
3. Sorting the unique `inventory_item_id` list ascending and locking all affected rows in **one deterministic query**:
   ```sql
   SELECT *
   FROM inventory_items
   WHERE id = ANY($1::uuid[]) AND deleted_at IS NULL
   ORDER BY id ASC
   FOR UPDATE;
   ```

### 4.2 End-to-End Deduction Sequence

```mermaid
sequenceDiagram
    participant POS as POS / Order Service
    participant C as pg PoolClient
    participant DB as PostgreSQL 16

    POS->>C: BEGIN
    C->>DB: Check idempotency (pos_order_id not already deducted)
    C->>DB: Load active recipe_versions (is_current = TRUE) + recipe_lines + unit_conversions
    Note over POS: Convert dosing units -> stock units & aggregate totals per item_id
    C->>DB: SELECT * FROM inventory_items WHERE id = ANY($1) AND deleted_at IS NULL ORDER BY id ASC FOR UPDATE
    DB-->>POS: All affected ingredient rows locked in UUID order
    alt Missing conversion, archived item, or any item has current_stock < total_required
        POS->>C: ROLLBACK (400 INSUFFICIENT_STOCK or 422 RECIPE_CONFIG_ERROR)
    else All ingredients have sufficient stock
        C->>DB: UPDATE inventory_items SET current_stock = current_stock - delta, updated_at = NOW()
        C->>DB: INSERT INTO stock_movements (movement_type='OUT', reason='RECIPE_DEDUCTION', recipe_version_id, audit_metadata)
        POS->>C: COMMIT
    end
    POS->>C: client.release()
```

### 4.3 Idempotency Against Duplicate POS Retries
Network retries from a POS terminal must never deduct stock twice for the same receipt. Each automated deduction stamps `audit_metadata` with `{"pos_order_id": "...", "variant_sku": "...", "cups_sold": 2}` and enforces a unique expression index on `(item_id, (audit_metadata->>'pos_order_id'), recipe_version_id) WHERE reason = 'RECIPE_DEDUCTION'`, turning duplicate webhook/API retries into safe idempotent responses.

---

## 5. Shelf-Life and Expiry Tracking Design

Coffee shop perishables (fresh milk, cream, syrups) require shelf-life visibility alongside low-stock thresholds:

1. **Lightweight Delivery Expiry (`stock_movements.expires_at`):**
   - In the 11-table Stage 2 schema, `stock_movements` adds an optional `expires_at TIMESTAMPTZ` column populated on `IN` (`DELIVERY`) movements (paired with optional `batch_code` in `audit_metadata`).
   - Enables upcoming-expiry dashboard queries (*"Deliveries expiring within 72 hours"*) without forcing baristas to select a specific lot barcode on every manual `OUT` or fast-paced POS drink sale.
2. **Future Lot-Level Balance Extension (If Strict FEFO Is Required):**
   - If multi-warehouse or strict per-batch remaining balance (`First-Expired, First-Out`) becomes mandatory in Stage 3, an `inventory_batches (id, item_id, movement_in_id, expires_at, remaining_quantity)` table attaches directly to `inventory_items` and `stock_movements` without altering any Stage 1 or Stage 2 columns.

---

## 6. Stage 2 Constraints Summary

| Table | Key Constraint / Index | Purpose |
| --- | --- | --- |
| `unit_conversions` | `UNIQUE (from_unit_id, to_unit_id)`, `CHECK (from_unit_id <> to_unit_id)`, `CHECK (multiplier > 0)` | Prevents duplicate, circular self-pairs, or zero/negative conversion factors. |
| `product_variants` | `UNIQUE (sku)`, `CHECK (base_price >= 0)` | Guarantees unique POS variant SKUs and non-negative menu pricing. |
| `recipe_versions` | `UNIQUE (variant_id, version_number)`, Partial `UNIQUE (variant_id) WHERE is_current = TRUE` | Guarantees monotonic version numbers and strictly one active formula per drink variant. |
| `recipe_lines` | `UNIQUE (recipe_version_id, inventory_item_id)`, `CHECK (quantity > 0)`, `idx_recipe_lines_item` | Prevents duplicate ingredient entries in one version and accelerates reverse ingredient impact lookups. |
| `stock_movements` | `CHECK (reason <> 'RECIPE_DEDUCTION' OR (movement_type = 'OUT' AND recipe_version_id IS NOT NULL))` | Ensures automated BOM deductions always point to an immutable `recipe_version_id` and record negative deltas. |

---

## 7. Mentor Q&A Reference (Stage 2 Defense)

| Question | Answer |
| --- | --- |
| **Why link recipes to `product_variants` instead of `products`?** | A *Medium 12oz Latte* (`18 g` coffee, `180 ml` milk, `12oz` cup) and a *Large 16oz Latte* (`36 g` coffee, `240 ml` milk, `16oz` cup) consume different quantities and different cup SKUs. Attaching BOMs to `product_variants` models real café portioning accurately. |
| **What happens to past stock movements when the owner changes a drink recipe?** | Nothing in history changes. Updating a recipe publishes a new `recipe_versions` row (`v2`, `is_current = TRUE`) and marks `v1` as `is_current = FALSE`. Past `stock_movements` rows keep pointing to `v1` via `recipe_version_id`. |
| **How do you handle unit mismatch (buying milk in Liters, pouring in Milliliters)?** | `inventory_items.unit_id` stores the warehouse unit (`L`), `recipe_lines.recipe_unit_id` stores the barista unit (`ml`), and `unit_conversions` stores the exact `NUMERIC(12, 6)` multiplier (`0.001000`) applied during `RECIPE_DEDUCTION`. |
| **How do you prevent deadlocks when two POS orders deduct overlapping ingredients at the same time?** | The backend aggregates total required quantities per `inventory_item_id` across the entire order and locks all rows in sorted UUID order (`ORDER BY id ASC FOR UPDATE`) inside one `withTransaction` block. |
