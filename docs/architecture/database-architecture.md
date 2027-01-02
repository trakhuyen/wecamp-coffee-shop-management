# Database Architecture

This document explains how the FreshBrew backend connects to PostgreSQL, executes queries safely, enforces concurrency and ledger integrity, and scales from the Phase 1 core schema to Stage 2 features.

---

## 1. Architecture at a Glance

| Aspect | Implementation | Source File |
| --- | --- | --- |
| **Database Engine** | PostgreSQL 16 | `server/database/migrations/001_init_core_schema.sql` |
| **Node.js Driver** | `pg` (`node-postgres`), no ORM | `server/src/config/db.js` |
| **Connection Model** | Shared `pg.Pool` via `DATABASE_URL` | `server/src/config/db.js` |
| **Transaction Helper** | `withTransaction(work)` (`BEGIN` / `COMMIT` / `ROLLBACK` / `release`) | `server/src/config/transaction.js` |
| **SQL Layer** | Isolated in `*.repository.js` (parameterized `$1, $2, ...`) | `server/src/repositories/*.repository.js` |
| **Concurrency Control** | Pessimistic row-level locking (`SELECT ... FOR UPDATE` and `FOR SHARE`) | `server/src/repositories/movement.repository.js` |
| **Phase 1 Core Scope** | 6 tables (`users`, `categories`, `units`, `suppliers`, `inventory_items`, `stock_movements`) | `docs/architecture/erd-core.dbml` |
| **Current Runtime (`001` + `002`)** | 8 tables (adds flat `recipes` and `recipe_lines` via `002_add_recipes.sql`) | `server/database/migrations/002_add_recipes.sql` |
| **Stage 2 Target (`003`)** | 12-table extended schema evolving `002` recipes into variant-level versioned BOM, unit conversions, idempotent POS deduction (`pos_order_deductions`), and delivery expiry (`database-architecture-stage2.md`) | `docs/architecture/erd-scalability.dbml` |

---

## 2. Backend-to-Database Connection (`pg.Pool`)

FreshBrew connects to PostgreSQL directly through `node-postgres` (`pg`) without an ORM. All connection setup lives in `server/src/config/db.js`:

1. **Fail-Fast Configuration (`config/env.js`):** On startup, the server validates that both `DATABASE_URL` and `JWT_SECRET` are present before opening any port.
2. **Connection Pooling (`pg.Pool`):** A single `Pool` instance manages reusable TCP connections to PostgreSQL:
   - **Standard reads and single-statement writes** call `query(text, params)`, which borrows an available connection for one statement and returns it immediately.
   - **Multi-statement transactions** borrow a dedicated `PoolClient` via `pool.connect()` inside `withTransaction(work)` so every statement runs on the same database session.
3. **Numeric Type Parsing (`OID 1700`):** By default, `pg` returns PostgreSQL `NUMERIC` / `DECIMAL` columns as strings. FreshBrew registers a custom parser (`pg.types.setTypeParser(1700, ...)`) at startup so `current_stock`, `reorder_level`, and `unit_cost` arrive in JavaScript as native `number` values (`null` preserved).
4. **Idle Client Resilience:** `pool.on('error', ...)` logs unexpected background disconnects (for example, when a local Docker PostgreSQL container restarts) instead of crashing the Node.js process with an unhandled event.

```mermaid
flowchart LR
    S["Service Layer (*.service.js)"] -->|"Read / Single Write"| R["Repository (*.repository.js)"]
    S -->|"Multi-step Write"| T["withTransaction(work)"]
    R -->|"query(sql, params)"| P["pg.Pool (config/db.js)"]
    T -->|"pool.connect() -> client"| P
    T -->|"pass client"| R
    P -->|"TCP / DATABASE_URL"| DB[("PostgreSQL 16")]
```

---

## 3. Query Execution and SQL Safety

SQL statements exist **only** inside `*.repository.js` files. Controllers and services never write SQL, and repositories never know about HTTP status codes.

### 3.1 Parameterized Queries (`$1, $2, ...`)
Every runtime value (UUIDs, search terms, quantities, timestamps, pagination limits) is passed through the `params` array of `pool.query(text, params)` or `client.query(text, params)`. PostgreSQL binds values separately from the SQL AST, eliminating SQL injection and allowing execution plan reuse.

### 3.2 Dynamic Identifier Whitelists and `ILIKE` Escaping
PostgreSQL does not allow parameter placeholders for column names or sort directions (`ORDER BY $1` sorts by a constant string, not a column). FreshBrew protects dynamic SQL clauses with frozen whitelists in the repository layer:
- **Sorting (`SORT_COLUMNS`):** Maps allowed API sort keys (`name`, `currentStock`, `updatedAt`) to exact SQL columns (`i.name`, `i.current_stock`, `i.updated_at`), falling back to `i.name` and restricting direction strictly to `ASC` or `DESC` (with `i.id ASC` as a deterministic tie-breaker).
- **Partial Updates (`UPDATABLE_COLUMNS`):** Maps allowed `PUT /api/v1/items/:id` fields to database columns. `current_stock` is intentionally omitted from this map so stock can never be overwritten through metadata updates.
- **Literal Search (`escapeLike`):** Escapes `%`, `_`, and `\` before wrapping user input in `%...%` for `ILIKE` searches, ensuring searches like `50%` match literal characters rather than acting as wildcards.

### 3.3 Consistent Pagination and Date Filtering
- **Parallel Data + Count:** List endpoints (`findItems`, `findMovements`) execute the paginated `SELECT` (`LIMIT` / `OFFSET`) and `SELECT COUNT(*)::int` concurrently via `Promise.all` using the exact same `WHERE` conditions so total page metadata never drifts.
- **Inclusive Date Boundaries:** Audit history filters (`from`, `to`) evaluate whole days inclusively in SQL (`m.created_at >= $n::date` and `m.created_at < $m::date + 1`), capturing all movements up to `23:59:59.999` on the end date.

---

## 4. Transactions and Concurrency Control

Inventory systems fail if two staff members deduct stock at the exact same moment and both read stale `current_stock`. FreshBrew prevents race conditions at the database session level.

### 4.1 Shared Transaction Wrapper (`withTransaction`)
`server/src/config/transaction.js` centralizes transaction lifecycle management:
1. Acquires a dedicated `client` from `pool.connect()`.
2. Executes `BEGIN`.
3. Runs `await work(client)`.
4. Executes `COMMIT` on success, or `ROLLBACK` if any validation rule (`ApiError`) or database constraint throws.
5. Always calls `client.release()` in `finally` so failed requests never leak connections or exhaust the pool.

### 4.2 Case 1: Atomic Stock Movement (`POST /api/v1/movements`)
Every `IN`, `OUT`, and `ADJUST` operation executes inside one transaction (`movement.service.js`):

```mermaid
sequenceDiagram
    participant S as movement.service.js
    participant C as pg PoolClient
    participant DB as PostgreSQL 16

    S->>C: BEGIN
    C->>DB: SELECT * FROM inventory_items WHERE id = $1 AND deleted_at IS NULL FOR UPDATE
    DB-->>S: Locked item row (concurrent requests on this item wait here)
    opt Movement is IN with a supplier
        C->>DB: SELECT id FROM suppliers WHERE id = $1 AND deleted_at IS NULL FOR SHARE
        DB-->>S: Verified active supplier (cannot be modified mid-tx)
    end
    Note over S: Compute quantityDelta, stockAfter, and Weighted Average Cost (WAC)
    alt stockAfter < 0 or quantityDelta == 0 or stockAfter > MAX_STOCK
        S->>C: ROLLBACK (throws 400 ApiError)
    else Valid stock transition
        C->>DB: UPDATE inventory_items SET current_stock = $2, unit_cost = $3, updated_at = NOW()
        C->>DB: INSERT INTO stock_movements (..., clock_timestamp()) RETURNING *
        C->>DB: SELECT updated item details on same client
        S->>C: COMMIT
    end
    S->>C: client.release()
```

Key concurrency and accounting details in this flow:
- **Row-Level Exclusive Lock (`FOR UPDATE`):** Locks the target `inventory_items` row until `COMMIT` or `ROLLBACK`. A second concurrent `OUT` request for the same ingredient blocks at `SELECT ... FOR UPDATE`, then reads the updated `current_stock` after the first transaction commits—preventing lost updates and negative stock.
- **Row-Level Shared Lock (`FOR SHARE`):** When recording an `IN` delivery linked to a supplier, `SELECT ... FOR SHARE` ensures the supplier remains active until the movement row is committed.
- **Weighted Average Cost (WAC):** On `IN` movements that supply a new `unitCost`, the service recalculates `inventory_items.unit_cost` atomically while stamping the raw batch price into `stock_movements.unit_cost_at_time` for historical valuation. Omitting `unitCost` preserves the current `unit_cost`.
- **Exact Intra-Transaction Ordering:** `insertMovement` uses `clock_timestamp()` rather than `NOW()` (which freezes at `BEGIN`), preserving true wall-clock ordering across rapid operations.

### 4.3 Case 2: Item Onboarding with Initial Stock (`POST /api/v1/items`)
Creating an ingredient also runs inside `withTransaction` (`item.service.js`):
- Inserts the new `inventory_items` row (normalizing the SKU or auto-generating `FB-<HEX>`).
- If `initialStock > 0`, immediately inserts a matching `stock_movements` row (`movement_type = 'IN'`, `reason = 'INITIAL_STOCK'`, `stock_before = 0`, `stock_after = initialStock`) on the same `client`.
- If recording the initial ledger entry fails (for example, no active owner user exists), the item insert rolls back so `current_stock` never exists without an audit trail.

---

## 5. Data Integrity and Constraint Model

FreshBrew uses a **defense-in-depth** approach: Joi validates request shapes at the router, Services enforce business rules with friendly error codes, and PostgreSQL enforces hard invariants even if queried directly via SQL tools.

### 5.1 Numeric Precision and Derived Stock Status
- **Exact Decimal Storage:** Quantities use `NUMERIC(12, 3)` (supporting fractional units such as `0.250 kg` or `1.500 L` without floating-point rounding drift) and currency fields use `NUMERIC(12, 2)`.
- **Derived Status (Never Stored):** `inventory_items` intentionally has **no `stock_status` column**. Storing status creates a synchronization risk whenever `current_stock` or `reorder_level` changes. Instead, `OUT` (`current_stock <= 0`), `LOW` (`current_stock <= reorder_level`), and `OK` (`current_stock > reorder_level`) are computed dynamically using identical logic in JavaScript (`computeStockStatus`) and SQL (`STOCK_STATUS_SQL` `CASE` expression).

### 5.2 Database `CHECK` Constraints
Defined in `001_init_core_schema.sql`:

| Table | Constraint | Rule Enforced |
| --- | --- | --- |
| `users` | `chk_users_role` | `role IN ('OWNER', 'STAFF')` |
| `inventory_items` | `chk_items_current_stock` | `current_stock >= 0` (hard floor against negative stock) |
| `inventory_items` | `chk_items_reorder_level` | `reorder_level >= 0` |
| `inventory_items` | `chk_items_unit_cost` | `unit_cost >= 0` |
| `stock_movements` | `chk_movements_type` | `movement_type IN ('IN', 'OUT', 'ADJUST')` |
| `stock_movements` | `chk_movements_reason` | `reason IN ('DELIVERY', 'DAILY_USAGE', 'WASTE', 'SPOILAGE', 'CORRECTION', 'INITIAL_STOCK')` |
| `stock_movements` | `chk_movements_quantity_delta` | `quantity_delta <> 0` (blocks zero-delta noise entries) |
| `stock_movements` | `chk_movements_stock_before` / `_after` | `stock_before >= 0` and `stock_after >= 0` |
| `stock_movements` | `chk_movements_stock_math` | `stock_after = stock_before + quantity_delta` (guarantees ledger math) |
| `stock_movements` | `chk_movements_type_sign` | `IN` requires `delta > 0`; `OUT` requires `delta < 0`; `ADJUST` requires `delta <> 0` |
| `stock_movements` | `chk_movements_unit_cost` | `unit_cost_at_time IS NULL OR unit_cost_at_time >= 0` |

### 5.3 PostgreSQL Error Code Translation
Services catch deterministic database constraint errors and translate them into structured API errors instead of leaking raw SQL stack traces:
- **`23505` (`unique_violation`):** Mapped in `item.service.js` to `409 DUPLICATE_SKU` when creating or renaming an active ingredient to an existing active SKU.
- **`23503` (`foreign_key_violation`):** Mapped in `master.service.js` to `409 RESOURCE_IN_USE` when attempting to hard-delete a category still referenced by active or archived items.

---

## 6. Lifecycle, Soft Delete, and Audit Preservation

Every foreign key in the core schema uses **`ON DELETE RESTRICT`**—never `ON DELETE CASCADE`—so historical stock movements cannot be silently wiped or orphaned.

| Entity | Deletion Strategy | Behavior on Active Queries | Behavior on Historical Ledger (`stock_movements`) |
| --- | --- | --- | --- |
| **`inventory_items`** | **Soft Delete** (`deleted_at = NOW()`) | Excluded (`WHERE i.deleted_at IS NULL`) from catalog, alerts, KPIs, and new movements (`404`). | **Preserved.** Global `GET /api/v1/movements` joins `inventory_items` *without* `deleted_at IS NULL` so past movements still display item name and SKU. |
| **`suppliers`** | **Soft Delete** (`deleted_at = NOW()`) | Excluded from active dropdowns; active items `LEFT JOIN suppliers ... AND s.deleted_at IS NULL` so archived default suppliers resolve to `null`. | **Preserved.** Historical `IN` movements retain full supplier attribution (`LEFT JOIN suppliers s ON s.id = m.supplier_id`). |
| **`categories`** | **Hard Delete** (`DELETE FROM categories`) | Deleted if unused; blocked with `409 RESOURCE_IN_USE` (`ON DELETE RESTRICT`) if any active or soft-deleted item references it. | Indirectly protected via `inventory_items.category_id`. |
| **`units` / `users`** | **Protected Master / Account Data** | `users` use `is_active = FALSE` to revoke login access while keeping `created_by` attribution intact. | Protected by `ON DELETE RESTRICT` on `inventory_items.unit_id` and `stock_movements.created_by`. |
| **`stock_movements`** | **Append-Only Ledger** | No `UPDATE` or `DELETE` endpoints exist. Corrections are recorded as new `ADJUST` (`CORRECTION`) entries. | Complete chronological audit trail from `INITIAL_STOCK` onward. |

### Partial Unique Index for SKU Reuse
Because archived items remain in `inventory_items`, a standard `UNIQUE (sku)` constraint would permanently block reusing an archived SKU. FreshBrew solves this with a **partial unique index**:

```sql
CREATE UNIQUE INDEX idx_items_sku_active
  ON inventory_items (sku)
  WHERE deleted_at IS NULL;
```

Active items strictly enforce unique SKUs, while archived rows (`deleted_at IS NOT NULL`) do not block future onboarding.

---

## 7. Indexing Strategy

Indexes in `001_init_core_schema.sql` target the exact predicates and sort orders used by Dashboard, Catalog, and Audit History queries:

- **`idx_items_sku_active` (`UNIQUE` on `(sku) WHERE deleted_at IS NULL`):** Enforces active SKU uniqueness and accelerates SKU lookups while skipping soft-deleted rows.
- **`idx_items_category` (on `(category_id) WHERE deleted_at IS NULL`):** Speeds up category filtering on `/inventory` and foreign-key checks.
- **`idx_items_low_stock` (on `(current_stock, reorder_level) WHERE deleted_at IS NULL`):** Supports Dashboard KPI aggregations and `findAlertItems` (`current_stock <= reorder_level`) across active inventory.
- **`idx_movements_item_date` (on `(item_id, created_at DESC)`):** Optimizes per-item audit history (`GET /api/v1/items/:id/movements`) ordered newest-first.
- **`idx_movements_type_date` (on `(movement_type, created_at DESC)`):** Optimizes global ledger filtering by movement type (`IN`, `OUT`, `ADJUST`) sorted by `created_at DESC`.

---

## 8. Migrations and Test Database Isolation

- **Plain SQL Migrations (`server/database/migrations/`):** Ordered SQL files (`001_init_core_schema.sql`, `002_add_recipes.sql`, etc.), each wrapped in `BEGIN ... COMMIT` with `IF NOT EXISTS` guards so schema initialization is atomic, readable, and reproducible without ORM migration lock-in.
- **Per-Suite Integration Test Databases (`server/tests/helpers/testDatabase.js`):** Integration tests never touch the local development/demo database. Each test suite creates and resets its own isolated database matching `^freshbrew_test_[a-z_]+$`, verifies `SELECT current_database()` as a safety guard, rebuilds `public` by executing **every `.sql` migration file in `server/database/migrations/` in sorted name order** (not just `001`), and exercises real PostgreSQL locks and constraints via Supertest.

---

## 9. Design Rationale and Stage 2 Scalability Path (Q&A Reference)

### 9.1 Why These Design Choices?

| Question | Answer |
| --- | --- |
| **Why raw `pg` instead of an ORM (Prisma / TypeORM / Sequelize)?** | The core MVP has 6 focused tables, relies heavily on explicit row locks (`FOR UPDATE` / `FOR SHARE`), partial unique indexes, and custom SQL expressions (`CASE` status filtering, ratio-based alert sorting). Raw parameterized SQL keeps queries transparent, avoids ORM abstraction leaks, and makes transaction boundaries explicit for all team members. |
| **How is negative stock prevented under concurrent requests?** | Three layers: (1) UI live validation in `StockMovementDialog`, (2) pessimistic row locking (`SELECT ... FOR UPDATE`) + service check (`400 INSUFFICIENT_STOCK`) inside `withTransaction`, and (3) PostgreSQL `CHECK (current_stock >= 0)` as the final database guarantee. |
| **Why is `stock_movements` append-only instead of editing `current_stock` directly?** | Direct stock edits destroy accountability. Blocking `currentStock` in `PUT /items/:id` and requiring an `IN`, `OUT`, or `ADJUST` transaction guarantees that every stock change records *who* made it, *when*, *why*, and the exact `stock_before` → `stock_after` delta. |
| **Why soft delete items and suppliers instead of `ON DELETE CASCADE`?** | `CASCADE` would erase past deliveries and consumption records whenever a seasonal ingredient or former supplier is retired, corrupting historical cost and usage reports. Soft delete (`deleted_at`) hides retired records from daily workflows while keeping the ledger intact. |

### 9.2 How Current Baseline (`001` + `002`) Scales to Stage 2 (`003` / `erd-scalability.dbml`)
On `main`, FreshBrew already runs an **8-table baseline** (`001_init_core_schema.sql` + `002_add_recipes.sql`, adding flat `recipes` and `recipe_lines` with `POST /api/v1/recipes/:id/prepare` writing `OUT` / `DAILY_USAGE`). Stage 2 expands this baseline to **12 tables** via migration `003_upgrade_pos_and_versioned_bom.sql` without breaking inventory or recipe workflows (full details in [database-architecture-stage2.md](database-architecture-stage2.md)):

1. **Variant-Level Versioned BOM & Unit Conversions (`products`, `product_variants`, `recipe_versions`, `recipe_lines`, `unit_conversions`):**
   - Backfills existing `002` `recipes` into `products` + a default `'Standard'` variant + `recipe_versions` (`version_number = 1`, `is_current = TRUE`), and upgrades `recipe_lines` in-place via `ALTER TABLE` (preserving `item_id` and adding `recipe_version_id`, `recipe_unit_id`).
   - Widens stock and ledger quantity columns from `NUMERIC(12, 3)` to `NUMERIC(14, 6)` so fine dosing conversions (`g` → `kg`, `ml` → `L` via `unit_conversions`) stay exact down to sub-gram amounts (e.g., `0.4 g = 0.000400 kg`).
   - Protects active ingredients against accidental soft-deletion at the service layer (`item.service.js` blocks archiving with `409 INGREDIENT_IN_ACTIVE_RECIPE` if referenced by an active `recipe_version`).
2. **Idempotent POS Deduction (`pos_order_deductions` + Two-Tier Aggregation):**
   - Serializes concurrent POS retries at transaction start by inserting `pos_order_id` (`UNIQUE`) into `pos_order_deductions` with `ON CONFLICT DO NOTHING RETURNING id`, blocking duplicates even if a recipe flips from `v1` to `v2` mid-flight.
   - Aggregates demand per `item_id` for deterministic row locking (`ORDER BY id ASC FOR UPDATE`) and stock updates, then writes chained `OUT` (`RECIPE_DEDUCTION`) rows in `stock_movements` per `(item_id, recipe_version_id)` so `stock_before` → `stock_after` and `recipe_version_id` stay exact.
3. **Delivery Shelf-Life Tracking (`stock_movements.expires_at`):**
   - Adds nullable `expires_at` on `IN` deliveries (and `audit_metadata` batch context) to power upcoming-expiry alerts without altering `inventory_items.current_stock` as the single source of truth.
