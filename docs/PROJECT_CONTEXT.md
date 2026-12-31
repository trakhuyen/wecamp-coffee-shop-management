# FreshBrew — AI IDE Context & Technical Specification

> **Mục đích file này:** Cung cấp ngữ cảnh đầy đủ, thống nhất và không mâu thuẫn để làm input cho các phiên chat AI trong IDE. Mọi code sinh ra (SQL, Backend, Frontend, Test, Docs) **bắt buộc** tuân thủ tài liệu này.

---

## 1. Project Overview & Scope Guardrails

- **Project:** FreshBrew — Coffee Shop Inventory Management (WeCamp Batch 13 Capstone).
- **Team & Timeline:** 7 members, 2 business weeks (~30h/member).
- **Execution Priorities:**
  - **Backend & Database correctness first:** Focus on a clean layered architecture (routes, controllers, services, repositories), PostgreSQL data integrity, atomic transactions, and reliable REST APIs.
  - **Minimal, functional Frontend:** Keep UI clean, simple, and usable for the live demo flow (Dashboard, Inventory List/CRUD, Item Detail/History, Global History). Do **not** over-engineer animations, complex state managers (no Redux), or pixel-perfect design systems.
  - **Local-only Demo (No Cloud Deployment):** Runs locally via Docker Compose (PostgreSQL 16) + Node.js (`server`) + React (`client`). Must start in < 10 minutes following `README.md`.
- **Strict MVP Scope (Phase 1 — 6 Core Tables ONLY):**
  - **IN SCOPE:** `users`, `categories`, `suppliers`, `units`, `inventory_items`, `stock_movements`.
  - **OUT OF SCOPE (DO NOT generate tables, routes, or code for):**
    - `products`, `product_variants`, `recipe_versions` (Phase 2 scalability ERD only — do not implement).
  - **Stage 2 added after the MVP (#68):** `recipes` + `recipe_lines` (`002_add_recipes.sql`). Preparing a recipe writes ordinary `OUT` / `DAILY_USAGE` movements, so the 6 core tables are unchanged. Still out of scope: recipe versions, sub-recipes, automatic deduction from POS sales.
    - POS integration, automatic deduction from sales, multi-branch, multi-currency, payment/supplier ordering, AI features, cloud deployment, CSV export (unless explicitly requested after Must-Haves are done).
  - **Authentication (Phase 1):**
    - Login and current-user endpoints (`POST /api/v1/auth/login`, `GET /api/v1/auth/me`) use bcrypt password verification and JWT authentication (issue #32, PR #33).
    - Seed **1 default `OWNER` and 1 `STAFF` user** in `users` with bcrypt password hashes. Demo credentials are documented in `README.md`.
    - The default owner has UUID `16000000-0000-4000-8000-000000000001` on a fresh database. Resolve the active owner from the database when assigning `stock_movements.created_by` so existing owner accounts are supported.

---

## 2. Tech Stack & Actual Repository Layout

### Tech Stack (Locked-in)
- **Backend (`server/`):**
  - Runtime: Node.js v18+ with **ES Modules (`"type": "module"`)** — always use `import` / `export` and include `.js` extensions in relative imports.
  - Framework: **Express 5** (`express@^5.3.0`) — async route errors propagate automatically to the global error handler (no `express-async-errors` needed; avoid Express 4 wildcard `*` route syntax).
  - Database Driver: **`pg` (node-postgres)** with plain parameterized SQL (`$1, $2, ...`). No ORM (no Prisma/Sequelize/Knex).
  - Validation: **`joi`** (preferred, centralized via `src/middlewares/validate.js`).
  - Testing: **Jest + Supertest** (core API & transaction tests).
- **Database:** **PostgreSQL 16** running locally via `docker-compose.yml`.
- **Frontend (`client/`):** ReactJS (functional components, hooks), React Router, Tailwind CSS, Axios (or Fetch). Optional lightweight chart lib (Recharts/Chart.js) only if implementing the nice-to-have usage chart.

### Actual Repository Structure
> **Note:** The backend is organized by layer (`routes/`, `controllers/`, `services/`, `repositories/`, `validations/`), see #66. There is no `src/models/` folder: SQL lives in `repositories/`.

```text
wecamp-coffee-shop-management/
├── docker-compose.yml                  # PostgreSQL 16 local container
├── docs/
│   ├── PROJECT_CONTEXT.md              # This file (single source of truth)
│   ├── convention/                     # Project conventions (branching, commits, code-style, issues, PRs, testing, pr.xx.md)
│   ├── README.md                       # Index of the docs folder
│   ├── architecture/                   # backend-architecture.md, database-architecture.md, erd-core.dbml (Phase 1), erd-scalability.dbml (Phase 2 reference only, DO NOT implement)
│   └── diagrams/                       # Activity diagrams (Markdown + PNG)
├── server/                             # Node.js + Express 5 (ESM)
│   ├── .env.example                    # PORT=5000, DATABASE_URL=...
│   ├── database/
│   │   ├── migrations/
│   │   │   ├── 001_init_core_schema.sql
│   │   │   └── 002_add_recipes.sql      # Stage 2: recipes, recipe_lines
│   │   └── seeds/
│   │       ├── 001_dev_seed.sql
│   │       └── 002_recipes_seed.sql
│   ├── src/
│   │   ├── app.js                      # Express app setup: cors, json, /api/v1, 404, errorHandler
│   │   ├── server.js                   # Entrypoint (listens on env.port)
│   │   ├── config/
│   │   │   ├── env.js                  # Reads env vars; startup fails if DATABASE_URL or JWT_SECRET is missing
│   │   │   ├── db.js                   # pg Pool + NUMERIC(1700) parser
│   │   │   └── transaction.js          # withTransaction(): BEGIN / COMMIT / ROLLBACK
│   │   ├── routes/                     # index.js (mounts every router under /api/v1) + <feature>.routes.js
│   │   ├── controllers/                # <feature>.controller.js
│   │   ├── services/                   # <feature>.service.js (business rules, transactions)
│   │   ├── repositories/               # <feature>.repository.js (the only place with SQL)
│   │   ├── validations/                # <feature>.validation.js (Joi schemas)
│   │   ├── middlewares/
│   │   │   ├── errorHandler.js         # Global standardized JSON error handler
│   │   │   └── validate.js             # Request validation middleware (Joi)
│   │   └── utils/
│   │       ├── apiError.js             # Custom ApiError(statusCode, code, message)
│   │       └── stockStatus.js          # Shared stock status helper (OUT / LOW / OK)
│   └── tests/
└── client/                             # ReactJS SPA (minimal functional UI)
    └── src/
        ├── api/
        ├── components/
        ├── pages/                      # Dashboard.jsx, Inventory.jsx, History.jsx (+ ItemDetail)
        └── utils/
```

---

## 3. Backend Layered Architecture

Follow a strict layer separation, one folder per layer, files named `<feature>.<layer>.js` (details: `docs/architecture/backend-architecture.md`):

1. **`routes/*.routes.js`** (+ `validations/*.validation.js`)
   - Define Express Router endpoints and attach `validate(schema)` middleware.
   - Delegate directly to controller handlers.
2. **`controllers/*.controller.js`**
   - Extract `req.params`, `req.query`, `req.body`.
   - Call service methods and send standardized JSON responses (`200`, `201`) with `success: true`.
   - Never write SQL or business rules in controllers.
3. **`services/*.service.js`**
   - Encapsulate business logic, DB-row-to-camelCase mapping, and transactions via `withTransaction()` (`config/transaction.js`). No SQL here.
   - Throw `ApiError` for domain/validation failures (`400`, `404`, `409`).
4. **`repositories/*.repository.js`**
   - The only place with SQL: parameterized queries through `config/db.js`, returning raw rows. Functions that only run inside a transaction take a required `client` as the first argument; functions used both inside and outside one take an optional `db` (default: the pool) as the last argument.
5. **Master Data (`master.*.js`)**
   - Keep lookup endpoints (`categories`, `suppliers`, `units`) lightweight. Only add create/delete endpoints if needed; prioritize `GET` list endpoints for MVP dropdowns and filters.

---

## 4. Database Schema, Integrity & Naming Rules

### Naming & Type Precision
- **PostgreSQL:** `snake_case` for all tables, columns, indexes, and constraints.
- **JavaScript & JSON API:** **`camelCase` consistently** for all JS variables, functions, and JSON request/response keys (e.g., `currentStock`, `reorderLevel`, `unitCost`, `stockStatus`, `alertTriggered`). Map DB `snake_case` rows to `camelCase` in the service layer.
- **Primary Keys:** `UUID` (`gen_random_uuid()` via `pgcrypto` or built-in PostgreSQL 16 `gen_random_uuid()`).
- **Numeric Precision:**
  - Quantities (`current_stock`, `reorder_level`, `quantity_delta`, `stock_before`, `stock_after`): `NUMERIC(12, 3)`.
  - Currency (`unit_cost`, `unit_cost_at_time`): `NUMERIC(12, 2)`.
  - **Required DB Config (`server/src/config/db.js`):**
    ```js
    import pg from 'pg';
    pg.types.setTypeParser(1700, (val) => (val === null ? null : parseFloat(val)));
    ```
    Ensures PostgreSQL `NUMERIC` values serialize as JS `number` (not `string`) while preserving `null`.
- **Timestamps:** `TIMESTAMPTZ NOT NULL DEFAULT NOW()`.

### The 6 Core Tables (Official Schema — see `docs/architecture/erd-core.dbml`)
> **Domain boundary:** `inventory_items` represents **raw ingredients & supplies only** (no prep-recipes, sub-recipes, or finished drink products in Phase 1). Do **not** add any physical `restock_status` / `stock_status` column to avoid stale state.

1. **`users`**
   - `id UUID PK DEFAULT gen_random_uuid()`
   - `full_name VARCHAR(100) NOT NULL`
   - `email VARCHAR(150) UNIQUE NOT NULL`
   - `password_hash VARCHAR(255) NULL` *(bcrypt hash required for login; seeded OWNER and STAFF have hashes)*
   - `role VARCHAR(20) NOT NULL DEFAULT 'STAFF'` — `CHECK (role IN ('OWNER', 'STAFF'))`
   - `is_active BOOLEAN NOT NULL DEFAULT TRUE`
   - `created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`
   - `updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`
2. **`categories`**
   - `id UUID PK DEFAULT gen_random_uuid()`
   - `name VARCHAR(100) UNIQUE NOT NULL`
   - `description TEXT NULL`
   - `created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`
3. **`suppliers`**
   - `id UUID PK DEFAULT gen_random_uuid()`
   - `name VARCHAR(150) NOT NULL`
   - `contact_person VARCHAR(100) NULL`
   - `phone VARCHAR(30) NULL`
   - `email VARCHAR(150) NULL`
   - `notes TEXT NULL`
   - `deleted_at TIMESTAMPTZ NULL` *(Soft Delete)*
   - `created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`
   - `updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`
4. **`units`**
   - `id UUID PK DEFAULT gen_random_uuid()`
   - `code VARCHAR(20) UNIQUE NOT NULL` *(e.g., `kg`, `L`, `pcs`, `bottle`)*
   - `name VARCHAR(50) NOT NULL`
   - `created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`
5. **`inventory_items`**
   - `id UUID PK DEFAULT gen_random_uuid()`
   - `category_id UUID NOT NULL REFERENCES categories(id) ON DELETE RESTRICT`
   - `default_supplier_id UUID NULL REFERENCES suppliers(id) ON DELETE RESTRICT`
   - `unit_id UUID NOT NULL REFERENCES units(id) ON DELETE RESTRICT`
   - `sku VARCHAR(50) NOT NULL`
   - `name VARCHAR(150) NOT NULL`
   - `current_stock NUMERIC(12,3) NOT NULL DEFAULT 0`
   - `reorder_level NUMERIC(12,3) NOT NULL DEFAULT 0`
   - `unit_cost NUMERIC(12,2) NOT NULL DEFAULT 0`
   - `deleted_at TIMESTAMPTZ NULL` *(Soft Delete)*
   - `created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`
   - `updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`
6. **`stock_movements`**
   - `id UUID PK DEFAULT gen_random_uuid()`
   - `item_id UUID NOT NULL REFERENCES inventory_items(id) ON DELETE RESTRICT`
   - `supplier_id UUID NULL REFERENCES suppliers(id) ON DELETE RESTRICT` *(tracks actual supplier of an `IN` batch)*
   - `created_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT`
   - `movement_type VARCHAR(20) NOT NULL`
   - `reason VARCHAR(50) NOT NULL`
   - `quantity_delta NUMERIC(12,3) NOT NULL`
   - `stock_before NUMERIC(12,3) NOT NULL`
   - `stock_after NUMERIC(12,3) NOT NULL`
   - `unit_cost_at_time NUMERIC(12,2) NULL`
   - `note TEXT NULL`
   - `created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`

### Integrity Constraints, Indexes & Deletion Policies
- **CHECK Constraints (enforced in `001_init_core_schema.sql`):**
  - `users`: `role IN ('OWNER', 'STAFF')`
  - `inventory_items`: `current_stock >= 0`, `reorder_level >= 0`, `unit_cost >= 0`.
  - `stock_movements`:
    - `movement_type IN ('IN', 'OUT', 'ADJUST')`
    - `reason IN ('DELIVERY', 'DAILY_USAGE', 'WASTE', 'SPOILAGE', 'CORRECTION', 'INITIAL_STOCK')`
    - `quantity_delta <> 0`
    - `(movement_type = 'IN' AND quantity_delta > 0) OR (movement_type = 'OUT' AND quantity_delta < 0) OR (movement_type = 'ADJUST' AND quantity_delta <> 0)`
    - `stock_before >= 0` AND `stock_after >= 0`
    - `stock_after = stock_before + quantity_delta`
    - `unit_cost_at_time IS NULL OR unit_cost_at_time >= 0`
- **Indexes:**
  - `CREATE UNIQUE INDEX idx_items_sku_active ON inventory_items (sku) WHERE deleted_at IS NULL;`
  - `CREATE INDEX idx_items_category ON inventory_items (category_id) WHERE deleted_at IS NULL;`
  - `CREATE INDEX idx_items_low_stock ON inventory_items (current_stock, reorder_level) WHERE deleted_at IS NULL;`
  - `CREATE INDEX idx_movements_item_date ON stock_movements (item_id, created_at DESC);`
  - `CREATE INDEX idx_movements_type_date ON stock_movements (movement_type, created_at DESC);`
- **Foreign Keys & Deletion Policies:**
  - `categories` (`NOT NULL` on items): `ON DELETE RESTRICT`. Hard delete allowed ONLY if no `inventory_items` (including soft-deleted ones) reference it; otherwise return `409 Conflict`.
  - `suppliers` (`NULLABLE` via `default_supplier_id` & `stock_movements.supplier_id`): **Soft Delete** (`deleted_at = NOW()`). All FKs referencing `suppliers.id` use `ON DELETE RESTRICT` (NOT `SET NULL`, to preserve full supplier history). Filter `WHERE deleted_at IS NULL` in active dropdowns/lists.
  - `inventory_items`: **Soft Delete** (`deleted_at = NOW()`). `stock_movements.item_id` uses `ON DELETE RESTRICT`. Filter `WHERE deleted_at IS NULL` in active queries.
  - `units` & `users`: `ON DELETE RESTRICT`.

---

## 5. Core Domain Logic & Edge Cases

1. **Dynamic Stock Status (NO physical `status` column in DB):**
   - Computed dynamically in SQL / `src/utils/stockStatus.js`:
     - `currentStock === 0` -> `'OUT'`
     - `currentStock <= reorderLevel` -> `'LOW'`
     - `currentStock > reorderLevel` -> `'OK'`
2. **Creating an Item (`POST /api/v1/items`) with `initialStock > 0`:**
   - `sku`: DB requires `NOT NULL`. If client omits `sku`, auto-generate a deterministic/unique SKU in the service layer (e.g., `FB-<TIMESTAMP/SHORT_ID>`) or validate `sku` input; trim & uppercase `sku` before saving.
   - `unitCost`: DB is `NOT NULL DEFAULT 0`. If client omits `unitCost`, default to `0`.
   - Execute inside a single transaction (`BEGIN ... COMMIT`):
     1. `INSERT INTO inventory_items (..., default_supplier_id, current_stock, unit_cost) VALUES (...) RETURNING *`.
     2. If `initialStock > 0`, immediately `INSERT INTO stock_movements` with `movement_type = 'IN'`, `reason = 'INITIAL_STOCK'`, `supplier_id = defaultSupplierId || null`, `quantity_delta = initialStock`, `stock_before = 0`, `stock_after = initialStock`, `unit_cost_at_time = unitCost`, `created_by = defaultOwnerId`.
   - *(No `SELECT ... FOR UPDATE` needed on newly inserted rows.)*
3. **Atomic Stock Mutations (`IN`, `OUT`, `ADJUST`) & Concurrency:**
   - Every movement MUST execute inside `BEGIN ... COMMIT` using a dedicated `pool.connect()` client:
     1. Lock row: `SELECT * FROM inventory_items WHERE id = $1 AND deleted_at IS NULL FOR UPDATE`. If not found -> `404 Not Found`.
     2. Compute `quantityDelta`:
        - `IN`: positive `+quantity` (must be `> 0`). Resolve `supplierId`: use `req.body.supplierId` if provided, else fallback to `item.default_supplier_id` (verify active supplier if newly passed).
        - `OUT`: negative `-quantity` (input `quantity > 0`, stored as `-quantity`; `supplier_id = NULL`).
        - `ADJUST` (Stock Check / Physical Count): accepts `actualCounted` (or signed `quantityDelta`). If `actualCounted` is provided, `quantityDelta = actualCounted - currentStock`.
        - If `quantityDelta === 0` -> reject with `400 Bad Request` (`NO_STOCK_CHANGE`: "Adjusted stock equals current stock; no movement recorded.").
     3. Compute `stockAfter = currentStock + quantityDelta`.
        - If `stockAfter < 0` -> rollback and reject with `400 Bad Request` (`INSUFFICIENT_STOCK`).
     4. **Weighted Average Cost (WAC) on `IN`:**
        - If `movementType === 'IN'` and `unitCost` is provided (`>= 0`):
          - Set `unitCostAtTime = importUnitCost`.
          - If `currentStock === 0` or `oldUnitCost === 0`: `newUnitCost = importUnitCost`.
          - Else: `newUnitCost = Number((((currentStock * oldUnitCost) + (qtyIn * importUnitCost)) / (currentStock + qtyIn)).toFixed(2))`.
        - Otherwise, keep existing `inventory_items.unit_cost` (and for `OUT`/`ADJUST`, snapshot `unitCostAtTime = item.unit_cost`).
     5. Update `inventory_items` (`current_stock = stockAfter`, `unit_cost = newUnitCost`, `updated_at = NOW()`).
     6. Insert into `stock_movements` (`item_id`, `supplier_id`, `movement_type`, `reason`, `stock_before`, `stock_after`, `quantity_delta`, `unit_cost_at_time`, `note`, `created_by`).
     7. `COMMIT` (and `ROLLBACK` in `catch`, `client.release()` in `finally`).
4. **Restock Alert Trigger:**
   - After updating `current_stock`, compute `stockStatus` from `stockAfter` and `reorderLevel`.
   - Return `alertTriggered: stockAfter <= reorderLevel` (`boolean`) and `stockStatus: 'LOW' | 'OUT' | 'OK'` in the movement creation response payload.

---

## 6. REST API Contract (`/api/v1`) & Error Handling

### Base URL & Conventions
- Prefix: `/api/v1` (Health check at `GET /` or `GET /api/v1/health`).
- Plural resource nouns; always exclude soft-deleted records (`deleted_at IS NULL`) in standard `GET` queries.
- All JSON keys use **`camelCase`**.

### Core Endpoints (MVP)
- **Master Data**
  - `GET /api/v1/categories` — All categories, sorted by `name`.
  - `DELETE /api/v1/categories/:id` — Hard delete. Returns `200` with `{ id }`, or `409` (`RESOURCE_IN_USE`) if any item references it (including soft-deleted items).
  - `GET /api/v1/units` — All units, sorted by `name`.
  - `GET /api/v1/suppliers` — Active suppliers only, sorted by `name`.
  - `POST /api/v1/suppliers` — Create supplier (`name`, optional `contactPerson`, `phone`, `email`, `notes`). Returns `201`.
  - `PUT /api/v1/suppliers/:id` — Update only the supplied fields (at least one). `null` or an empty string clears an optional field.
  - `DELETE /api/v1/suppliers/:id` — Soft delete (`deleted_at = NOW()`). Returns `200` with `{ id, deletedAt }`.
  - *(Optional if needed: `POST /api/v1/categories`)*
- **Inventory Items**
  - `GET /api/v1/items` — Query params: `search` (by name/sku), `categoryId`, `status` (`OK | LOW | OUT`), `sortBy` (`name | currentStock | updatedAt`), `sortOrder` (`asc | desc`), `page`, `limit`.
  - `GET /api/v1/items/:id` — Item details + computed `stockStatus` (and optionally recent movements or fetched via movements endpoint).
  - `POST /api/v1/items` — Create item (`name`, `categoryId`, `unitId`, optional `sku` [auto-generated if omitted], `initialStock` [default `0`], `reorderLevel` [default `0`], `unitCost` [default `0`], `defaultSupplierId`). Returns `201`.
  - `PUT /api/v1/items/:id` — Update item metadata (`name`, `sku`, `categoryId`, `unitId`, `defaultSupplierId`, `reorderLevel`, `unitCost`). Do **not** mutate `currentStock` directly via `PUT` (use `/movements`).
  - `DELETE /api/v1/items/:id` — Soft delete (`deleted_at = NOW()`). Returns `200`.
- **Stock Movements**
  - `POST /api/v1/movements` — Record a stock change. Returns `201` with `{ movement, item }`, where `item` has the same fields as `GET /api/v1/items/:id`. Top-level `stockStatus` and `alertTriggered` are added in #20.
    - Common fields: `itemId`, `movementType`, `reason`, optional `note`.
    - `IN`: `quantity` (`> 0`), optional `supplierId`, `unitCost` (`>= 0`). Reason: `DELIVERY`. Without `supplierId`, uses the item's default supplier, or no supplier if that one was soft-deleted. Without `unitCost`, the item's cost stays the same.
    - `OUT`: `quantity` (`> 0`). Reason: `DAILY_USAGE`, `WASTE` or `SPOILAGE`.
    - `ADJUST`: exactly one of `actualCounted` (`>= 0`) or signed `quantityDelta`. Reason: `CORRECTION`.
    - Quantities allow up to 3 decimals and `unitCost` up to 2. Both must be JSON numbers, not strings. Fields that do not belong to the movement type are rejected. `INITIAL_STOCK` is reserved for `POST /api/v1/items`.
    - Errors: `400` (`VALIDATION_ERROR`, `INSUFFICIENT_STOCK`, `NO_STOCK_CHANGE`, `DEFAULT_OWNER_NOT_FOUND`), `404` (`NOT_FOUND` for an unknown or soft-deleted item or supplier).
  - `GET /api/v1/movements` — Global movement history, newest first, including soft-deleted items. Query params: `itemId`, `supplierId`, `type` (`IN | OUT | ADJUST`), `from`, `to` (`YYYY-MM-DD`, both inclusive), `page`, `limit` (default `20`, max `100`).
  - `GET /api/v1/items/:id/movements` — Movement history of one active item, newest first. Query params: `page`, `limit` only. Returns `404` if the item is unknown or soft-deleted.
- **Dashboard**
  - `GET /api/v1/dashboard/summary` — Must-Have: `totalItems`, `lowStockCount`, `outOfStockCount`, `totalStockValue` (`SUM(current_stock * unit_cost)`, 2 decimals), `lowStockItems` (`LOW` and `OUT` items, same shape and order as `GET /api/v1/items/alerts`), `recentActivity` (10 latest movements, same shape as `GET /api/v1/movements`). Soft-deleted items are excluded everywhere, including `recentActivity`.
  - `GET /api/v1/dashboard/usage-stats` — Nice-to-Have: Query `days=7|30` (default `7`, today included), otherwise `400`. Counts `OUT` movements only and returns `{ days, dailyUsage, topUsedItems }`.
    - `dailyUsage`: one `{ date, totalQuantity, movementCount }` per day, oldest first; days without usage are `0`. Quantities of different units are added together, and usage of soft-deleted items is kept.
    - `topUsedItems`: up to 5 active items by total quantity, `{ itemId, itemName, itemSku, unitCode, totalUsed, movementCount }`.

- **Recipes (stage 2, #68)**
  - `GET /api/v1/recipes` — Active recipes sorted by `name`. Each has `lines` (`itemId`, `itemName`, `unitCode`, `quantity` per serving, `currentStock`, `stockStatus`, `available`), `costPerServing` (`SUM(quantity * unit_cost)`, 2 decimals) and `maxServings` (whole servings current stock covers; `0` if an ingredient is empty or deleted).
  - `GET /api/v1/recipes/:id` — One recipe, same shape. `404` if unknown or soft-deleted.
  - `POST /api/v1/recipes` — `name`, optional `description`, `imageUrl`, `lines` (1–30 of `{ itemId, quantity }`, `quantity > 0` with up to 3 decimals, each item once). Returns `201`. `409 DUPLICATE_RECIPE` for an active recipe with the same name (case-insensitive), `404` for an unknown ingredient.
  - `PUT /api/v1/recipes/:id` — Any of `name`, `description`, `imageUrl`, `lines` (replaces all lines).
  - `DELETE /api/v1/recipes/:id` — Soft delete. Past movements are kept.
  - `POST /api/v1/recipes/:id/prepare` — `servings` (integer 1–1000), optional `note`. In one transaction: locks every ingredient (`FOR UPDATE`, in id order), checks all of them first, then writes one `OUT` / `DAILY_USAGE` movement per ingredient (`quantity * servings`) with note `<recipe> x <servings>`. Returns `201` with `{ recipe, servings, movements, alerts, alertTriggered }`. `400 INSUFFICIENT_STOCK` (nothing is deducted) lists every short ingredient.

### Standardized JSON Response Envelope
- **Success (`200 OK`, `201 Created`):**
  ```json
  {
    "success": true,
    "data": {},
    "meta": {}
  }
  ```
- **Error (`400`, `404`, `409`, `500`):**
  ```json
  {
    "success": false,
    "error": {
      "code": "INSUFFICIENT_STOCK",
      "message": "Stock out quantity exceeds current available stock."
    }
  }
  ```

### HTTP Status Code Mapping
- `200 OK`: Successful `GET`, `PUT`, or soft `DELETE`.
- `201 Created`: Successful `POST` creating a resource or movement.
- `400 Bad Request`: Validation error (`VALIDATION_ERROR`), negative resulting stock (`INSUFFICIENT_STOCK`), or zero-delta adjustment (`NO_STOCK_CHANGE`).
- `404 Not Found`: Target UUID does not exist or is soft-deleted (`NOT_FOUND`).
- `409 Conflict`: Duplicate active `sku` (`DUPLICATE_SKU`), duplicate unique name, or hard-deleting a referenced category (`RESOURCE_IN_USE`).
- `500 Internal Server Error`: Unexpected server/DB error (`INTERNAL_ERROR`).

---

## 7. Frontend Minimal Scope (Demo-Driven)

Keep FE simple and strictly aligned to the 7-step Primary Demo Flow:
1. **Dashboard (`/`)**: 4 summary cards (`Total Items`, `Low Stock`, `Out of Stock`, `Stock Value`), Low-Stock Alerts list, Recent Activity table. *(Usage chart & Top Used Items are optional nice-to-have).*
2. **Inventory (`/inventory`)**: Search input, category & status filters, items table with `OK / LOW / OUT` badge, `Add Item` modal/form, row actions (`Stock In/Out/Adjust` dialog showing resulting stock preview, `Edit`, `Delete` with confirmation).
3. **Item Detail (`/inventory/:id`)**: Item metadata + chronological movement history table.
4. **History (`/history`)**: Global movement log filterable by date range and movement type (`IN / OUT / ADJUST`).
5. **UX basics**: Loading state, empty state, inline form validation, toast notifications for success/error (including low-stock alert toast when `alertTriggered === true`).

---

## 8. Git & GitHub Workflow (See `docs/convention/`)

- **Target Branch:** `main` (single trunk for 2-week sprint; never push directly to `main`; require >= 1 peer review approval + **Squash merge**).
- **Branch Naming:** `<type>/<issue-id>-<short-kebab-slug>` (or `<type>/<short-kebab-slug>` for general setup without an issue ID).
  - Types: `feat`, `fix`, `chore`, `docs`, `refactor`, `test`.
  - Examples: `feat/2-postgres-schema`, `feat/4-items-crud-api`, `feat/20-restock-alert`.
- **Commit Messages (Conventional Commits in English, imperative mood):**
  - Format: `<type>(<scope>): <imperative-subject> (#<issue-id>)`
  - Scopes: `db`, `items`, `movements`, `dashboard`, `master-data`, `api`, `client`, `docs`, `scaffold`, `test`.
  - Example: `fix(movements): prevent negative stock on concurrent OUT requests (#6)`
  - *(Do not invent an issue ID if none is provided by the user.)*
  - **STRICT RULE — NO AI Attribution / Cooperation:** Never add `Co-authored-by: ...`, `Generated with ...`, `AI-assisted`, or decorative emojis to commit messages, code comments, or PR descriptions.
- **Pull Requests:**
  - Title: `<type>(<scope>): <imperative-summary> (#<issue-id>)`
  - Body: Follow template `docs/convention/pr.xx.md` (local temporary drafts `pr.<number>.md` are gitignored and must not be committed).
  - Description MUST include `Closes #<issue-id>` (or `Fixes #<issue-id>` for bugs).
