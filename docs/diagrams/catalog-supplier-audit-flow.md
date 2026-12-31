# Catalog, Supplier, and Audit History Flow

## 1. Concise Business Flow

Supporting MVP workflows keep master data accurate, onboard ingredients safely, preserve historical ledger integrity, and enable fast audit lookups:

1. **Supplier Lifecycle (`/suppliers`):** The Shop Owner views active suppliers, creates or updates supplier contact records, and deactivates unused suppliers via soft delete (`deleted_at = NOW()`). Historical `IN` movements keep full supplier attribution under `ON DELETE RESTRICT`.
2. **Ingredient Onboarding (`/inventory`):** The owner adds a new ingredient using master lookups (`categories`, `units`, `suppliers`). The backend normalizes or auto-generates a unique SKU (`FB-<HEX>`), rejects active duplicates (`409 DUPLICATE_SKU`), and wraps creation in a transaction: if `initialStock > 0`, it also inserts an `IN` (`INITIAL_STOCK`) ledger row.
3. **Ingredient Metadata Updates, Archiving, and Category Deletion:**
   - Editing metadata (`PUT /api/v1/items/:id`) explicitly forbids `currentStock` mutations so all stock changes flow through `/api/v1/movements`.
   - Archiving an ingredient (`DELETE /api/v1/items/:id`) performs a soft delete (`deleted_at = NOW()`), hiding it from active lists and restock alerts while keeping audit history intact.
   - Deleting a category (`DELETE /api/v1/categories/:id`) is a hard delete that fails with `409 RESOURCE_IN_USE` if any active or soft-deleted item references it.
4. **Inventory Search and Movement Audit Trail (`/inventory`, `/inventory/:id`, `/history`):** The owner filters active ingredients by keyword, category, or derived status (`OK`, `LOW`, `OUT`), or inspects the chronological movement ledger filtered by ingredient, type, and validated date range (`from <= to`).

---

## 2. Activity Diagrams by Priority

Both diagrams use a horizontal layout (`flowchart LR`), 3 swimlanes (**Shop Owner**, **FreshBrew App**, **PostgreSQL Database**), standardized Mermaid shapes, and avoid the `&` character.

### Detailed Version: `catalog-supplier-audit-flow`

- **Diagram:** ![Catalog, supplier and audit flow, detailed version](images/activity-diagrams/catalog-supplier-audit-core.png)
- **Objective:** Show all supporting MVP decision branches, error paths, and database integrity rules in full detail.
- **Decision Branches:**
  - *Supplier action?* (`Create or update` vs. `Deactivate` soft delete).
  - *Active SKU unique?* (`409 DUPLICATE_SKU` loops back to form vs. proceed).
  - *Initial stock greater than 0?* (Single `inventory_items` insert vs. atomic transaction with `INITIAL_STOCK` movement).
  - *Edit or archive?* (`PUT /items/:id` metadata update vs. `DELETE /items/:id` soft delete).
  - *Category referenced by any item?* (`409 RESOURCE_IN_USE` vs. hard delete).
  - *Date range valid?* (`from > to` blocked before query vs. `GET /movements` ledger query).

### Compact Slide Version: `catalog-supplier-audit-flow-compact`

- **Diagram:** ![Catalog, supplier and audit flow, compact version](images/activity-diagrams/catalog-supplier-audit-compact.png)
- **Objective:** Condensed 3-swimlane version for appendix slides when presentation time is limited.

### Endpoint and UI Mapping

| Workflow | UI Route / Component | REST Endpoint | Database Behavior |
| --- | --- | --- | --- |
| Supplier CRUD | `/suppliers` (`Suppliers.jsx`) | `GET`, `POST`, `PUT`, `DELETE /api/v1/suppliers` | Soft delete via `deleted_at` |
| Load dropdowns | `ItemForm.jsx` | `GET /api/v1/categories`, `/units`, `/suppliers` | Active records only |
| Add ingredient | `/inventory` (`ItemForm.jsx`) | `POST /api/v1/items` | `idx_items_sku_active`, optional `INITIAL_STOCK` tx |
| Edit or archive item | `/inventory`, `/inventory/:id` | `PUT`, `DELETE /api/v1/items/:id` | Forbids `currentStock` edit; soft delete on `DELETE` |
| Delete category | API / Master data | `DELETE /api/v1/categories/:id` | Hard delete; `409` if referenced |
| Search and history | `/inventory`, `/history`, `/inventory/:id` | `GET /api/v1/items`, `GET /api/v1/movements` | Derived status filter; full ledger incl. archived items |

---

## 3. Key Technical Notes and Reverse-Fix Recommendations

- **Soft-Delete History Preservation:** Global history (`GET /api/v1/movements`) joins `inventory_items` and `suppliers` without `deleted_at IS NULL` so past transactions remain auditable even after an ingredient or supplier is archived.
- **Per-Item History vs. Global History:** `GET /api/v1/items/:id/movements` returns `404 NOT_FOUND` if the item is soft-deleted, whereas `GET /api/v1/movements?itemId=...` still returns historical records.
- **Recommended UI Addition (Category Management):** `DELETE /api/v1/categories/:id` is implemented in the backend (`master.routes.js`), but no category management screen exists in the frontend yet; if category editing/deletion is needed for admin users, expose a lightweight modal on `/inventory` or a master-data settings drawer.
