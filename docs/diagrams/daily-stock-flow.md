# Daily Stock Flow and Supporting Activity Diagrams

## 1. Concise Business Flow

FreshBrew models a single-store coffee shop inventory lifecycle around **dynamic stock thresholds** and an **atomic movement ledger**:

1. **Morning Sign-In and Dashboard Check:** The Shop Owner signs in at `/login` and opens the **Dashboard** (`/`) to review 4 KPI cards (Total Items, Low Stock, Out of Stock, Total Stock Value) and prioritized **Low-stock alerts** (`OUT` items first, then `LOW`).
2. **Receiving Deliveries (`IN` - `DELIVERY`):** When a supplier shipment arrives, the owner records a **Stock In** movement with delivered quantity, supplier, and optional unit cost. The system atomically updates `current_stock` and recalculates **Weighted Average Cost (WAC)**.
3. **Daytime Usage and Spoilage (`OUT` - `DAILY_USAGE`, `WASTE`, `SPOILAGE`):** Throughout service hours, consumed or discarded ingredients are logged via **Stock Out**. Both the UI live preview and database row-level lock (`SELECT ... FOR UPDATE`) block any deduction that would cause negative stock (`400 INSUFFICIENT_STOCK`).
4. **End-of-Day Physical Stocktake (`ADJUST` - `CORRECTION`):** At closing, the owner counts physical shelf stock. If counted stock differs from system stock (`actualCounted != currentStock`), the owner records an `ADJUST` movement; if it matches, no movement is needed (zero-delta submissions are rejected with `400 NO_STOCK_CHANGE`).
5. **Continuous Restock Evaluation and Reorder Decision:** Immediately after every `IN`, `OUT`, or `ADJUST` transaction, the system evaluates `stockAfter <= reorderLevel`. When triggered (`LOW` or `OUT`), the UI shows a warning toast, updates the header bell badge, and refreshes Dashboard alerts so the owner can check supplier contact details and place an order off-system (phone or email).

---

## 2. Activity Diagrams by Priority

All diagrams use a horizontal layout (`flowchart LR`), 3 swimlanes (**Shop Owner**, **FreshBrew App**, **PostgreSQL Database**), standardized Mermaid shapes, and avoid the `&` character.

### Priority 1 (Main Presentation Slide): `daily-stock-flow` — Core Daily Stock Operations Flow

- **Mermaid source:** `.agent/daily-stock-flow.md`
- **Objective:** Cover the complete end-to-end daily operational loop for the mid-project review (`#55` / `#17`), aligned with current UI and API contracts.
- **Key Decision Branches and Flows:**
  1. **Account Authentication (`POST /api/v1/auth/login`):** Validates credentials and `is_active` status. Rejects invalid or disabled accounts (`401` or `403`) and loops back to login input; issues an `8h` JWT on success and loads `GET /api/v1/dashboard/summary`.
  2. **Daily Stock Operation Dispatch:**
     - *Receive Delivery (`IN`):* Inputs quantity, supplier (falls back to item default supplier if omitted), and optional unit cost.
     - *Daily Usage or Spoilage (`OUT`):* Inputs quantity and reason (`DAILY_USAGE`, `WASTE`, `SPOILAGE`). Includes a Layer 1 UI guard (`quantity <= currentStock?`) before sending the request.
     - *End-of-Day Stocktake (`ADJUST`):* Checks if physical count differs from system stock. Ends the stocktake check if matched; otherwise submits `actualCounted` and note.
  3. **Atomic Transaction (`POST /api/v1/movements`):** Acquires row lock (`FOR UPDATE`), validates `stockAfter >= 0`, `stockAfter <= MAX_STOCK`, and `quantityDelta != 0`. Rolls back and returns `400` on violation (e.g., concurrent stock-out race); otherwise computes WAC (when `IN` includes `unitCost`), updates `inventory_items`, inserts `stock_movements`, and commits.
  4. **Restock Alert and Reorder Decision:** Evaluates `stockAfter <= reorderLevel`. Displays a success toast if `OK`; triggers `LOW` or `OUT` alerts if triggered, prompting the owner to inspect supplier contacts and either place an off-system order or monitor on Dashboard.

### Priority 1B (Compact Slide Version): `daily-stock-flow-compact` — Core Daily Stock Operations (Compact)

- **Mermaid source:** `.agent/daily-stock-flow-compact.md`
- **Objective:** Streamlined version with fewer nodes for fast 16:9 slide presentation while preserving all 3 swimlanes, the two required decision branches (`enough stock?`, `at or below reorder level?`), and end-of-day stocktake (`ADJUST`).

### Priority 2 (Appendix Slide): `catalog-supplier-audit-flow` — Catalog, Supplier, and Audit History Flow

- **Mermaid source:** `.agent/catalog-supplier-audit-flow.md`
- **Objective:** Cover supporting MVP workflows:
  1. **Supplier Management (`/suppliers`):** Create, update, or soft-delete (`deleted_at = NOW()`) suppliers while preserving historical `IN` movement attribution.
  2. **Ingredient Onboarding and Lifecycle (`/inventory`, `/inventory/:id`):** Enforce unique active SKU (`409 DUPLICATE_SKU`, auto-generating `FB-...` when blank), atomically record `INITIAL_STOCK` when `initialStock > 0`, forbid direct `currentStock` edits on `PUT`, soft-delete archived items, and block hard-deleting referenced categories (`409 RESOURCE_IN_USE`).
  3. **Search and Audit History (`/inventory`, `/history`):** Validate date ranges (`from <= to`) and query full `stock_movements` history including soft-deleted items.

---

## 3. Key Technical Notes and Reverse-Fix Recommendations (Code / UI)

### A. Core Design Guardrails Reflected in Diagrams
- **Derived Stock Status:** No physical `stock_status` column exists on `inventory_items`; `OUT` (`<= 0`), `LOW` (`<= reorderLevel`), and `OK` (`> reorderLevel`) are computed dynamically via `computeStockStatus()` and SQL.
- **Two-Layer Negative Stock Guard:** Layer 1 in `StockMovementDialog.jsx` prevents invalid submission; Layer 2 in `movement.service.js` (`SELECT ... FOR UPDATE` plus `CHECK (current_stock >= 0)`) prevents race conditions under concurrent requests.
- **Weighted Average Cost (WAC):** Omitting `unitCost` on `IN` preserves existing `unit_cost`. Providing `unitCost` sets `newUnitCost = importUnitCost` if `currentStock === 0` or `currentUnitCost === 0`, otherwise calculates weighted average rounded to 2 decimals.
- **Post-`IN` Alert Check:** Alert evaluation runs after every movement type, including `IN`. A partial delivery that leaves `stockAfter <= reorderLevel` still triggers a `LOW` alert.
- **MVP Scope Boundary:** Purchase orders and supplier payments are out of scope; supplier ordering happens off-system using contact details stored in `/suppliers` or `/inventory/:id`.
- **Source Reference Note:** Issue `#55` mentions `docs/backend-architecture.md` (not present in the repo); diagrams are verified directly against `docs/PROJECT_CONTEXT.md` and `server/src/modules/movements/movement.service.js`.

### B. Gaps on Current `main` vs. Real User Flow and Recommended Code / UI Fixes

1. **Unauthenticated Access Allowed on `main` (`App.jsx` and `movement.routes.js`):**
   - *Current `main` state:* Users can access `/`, `/inventory`, `/history`, and `/suppliers` without signing in, and `POST /api/v1/movements` uses `optionalAuth` (falling back to the default `OWNER` user).
   - *Why the diagram starts with Sign-In:* In real shop operations, staff and owners sign in at shift start so `created_by` accurately tracks accountability in the audit ledger.
   - *Recommended Code/UI fix:* Wrap `<Layout />` in `client/src/App.jsx` with an auth guard redirecting unauthenticated users to `/login`, and switch `POST /api/v1/movements` to `requireAuth` once auth integration is complete.
2. **Dashboard Summary Route Not Mounted on `main`:**
   - *Current `main` state:* `Dashboard.jsx` and `PageHeader.jsx` call `GET /api/v1/dashboard/summary`, while `server/src/modules/dashboard/dashboard.routes.js` on `main` is still an unmounted stub (pending merge from `feat/14-dashboard`).
   - *Why the diagram includes `GET /api/v1/dashboard/summary`:* It is the official landing data contract in `PROJECT_CONTEXT.md`.
   - *Recommended Code fix:* Merge `feat/14-dashboard` into `main` before the live demo so `VITE_USE_MOCK=false` works without `404`.
3. **Extra Clicks for `Stock out` / `Adjust` and Missing Supplier Contact on Alerts:**
   - *Current `main` state:* `Inventory.jsx` opens `StockMovementDialog` defaulted to `IN` for every row; `ItemDetail.jsx` has `Stock in` and `Stock out` buttons but no direct `Adjust` button; `RestockAlerts.jsx` omits default supplier name and phone inline.
   - *Why the diagram models direct actions:* Daytime `OUT`, closing `ADJUST`, and calling suppliers from alerts are high-frequency owner tasks.
   - *Recommended UI fix:* Add direct `Stock out` and `Adjust` triggers on `ItemTable` and `ItemDetail.jsx`, and show `defaultSupplierName` and phone inline inside `RestockAlerts.jsx`.
4. **Pre-filled `Unit cost` on `Stock in` (`StockMovementDialog.jsx`):**
   - *Current `main` state:* Opening `Stock in` pre-fills `unitCost` with the item's current `unitCost`. If an owner logs a delivery without an invoice and leaves it as-is, the old cost is submitted instead of omitting `unitCost`.
   - *Why the diagram treats `unitCost` as optional:* WAC should only recalculate when a new batch price is explicitly entered.
   - *Recommended UI fix:* Leave `unitCost` empty by default in `StockMovementDialog.jsx` and show the current cost in the placeholder/hint.
