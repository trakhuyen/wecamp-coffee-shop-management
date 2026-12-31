# FreshBrew — Coffee Shop Inventory Management

Phase 1 MVP inventory management backend and frontend built with Node.js, Express 5, PostgreSQL 16 (via Docker Compose), and React.

## Tech Stack

- **Database:** PostgreSQL 16 (Docker Compose)
- **Backend (`server/`):** Node.js (v20+, ES Modules), Express 5, `pg` (node-postgres), `joi`, `dotenv`, `cors`
- **Frontend (`client/`):** ReactJS

<details>
<summary> Project Structure </summary>

```text
├── client/                                 # ReactJS Frontend (SPA)
│   ├── public/
│   ├── src/
│   │   ├── api/                            # Axios instance & REST API calls
│   │   ├── components/                     # Shared UI (Layout, Modal, Toast, StatusBadge)
│   │   ├── pages/                          # 3 core pages: Dashboard.jsx, Inventory.jsx, History.jsx
│   │   ├── utils/                          # Datetime and currency format
│   │   ├── App.jsx
│   │   └── main.jsx
│   ├── .env.example
│   └── package.json
│
├── server/
│   ├── database/                           # DB schema & seed data
│   │   ├── migrations/
│   │   │   └── 001_init_core_schema.sql    # DDL with 6 tables, PK/FK, CHECK constraints, Indexes
│   │   └── seeds/
│   │       └── 001_dev_seed.sql            # Seed data for demo (Owner, Categories, Suppliers, Items, Logs)
│   ├── src/
│   │   ├── config/
│   │   │   ├── env.js                      # Environment variables (PORT, DATABASE_URL, JWT_*)
│   │   │   ├── db.js                       # PostgreSQL Pool (pg) + parseFloat for NUMERIC
│   │   │   └── transaction.js              # withTransaction() helper
│   │   ├── routes/
│   │   │   └── index.js                    # Mounts every module router under /api/v1
│   │   ├── middlewares/
│   │   │   ├── validate.js                 # Joi request validation middleware
│   │   │   └── errorHandler.js             # Centralized error handling and standardized JSON error responses
│   │   ├── modules/                        # Feature modules: routes → controller → service → repository
│   │   │   ├── health/                     # GET /api/v1/health
│   │   │   ├── items/                      # CRUD, soft delete, low-stock alerts
│   │   │   ├── movements/                  # IN, OUT, ADJUST (transaction + FOR UPDATE + WAC)
│   │   │   ├── dashboard/                  # Summary analytics queries and 7/30-day trend charts
│   │   │   ├── master-data/                # Categories, Suppliers, Units lookup
│   │   │   └── auth/                       # Login + current user (JWT)
│   │   ├── utils/
│   │   │   ├── stockStatus.js              # computeStockStatus(currentStock, reorderLevel)
│   │   │   └── apiError.js                 # Custom Error class (400, 404, 409)
│   │   ├── app.js                          # Express app setup: middleware, /api/v1, errorHandler
│   │   └── server.js                       # Starts the HTTP server on PORT
│   ├── tests/                              # Jest + Supertest unit & integration tests
│   ├── .env.example
│   ├── package.json
│   └── package-lock.json
│
├── docs/                                   # Architecture, conventions & ERD
│   ├── PROJECT_CONTEXT.md                  # Single source of truth for technical specs
│   ├── README.md                           # Index of the docs folder
│   ├── architecture/                       # Backend + DB architecture, ERD (DBML) for Phase 1 and Phase 2
│   ├── convention/                         # Branching, commits, PRs, code style, testing
│   └── diagrams/                           # Activity diagrams for the presentation
│
├── docker-compose.yml                      # Local PostgreSQL 16 with auto-init migrations & seed
├── .gitignore
├── LICENSE
└── README.md
```

</details>

## Getting Started

### Prerequisites

- Node.js (v20+ recommended) and npm
- Git
- PostgreSQL 16, either through Docker Desktop (installed and running, see step 2) or installed directly on your machine (see step 2b)

### 1. Environment Setup

Create `server/.env` from `server/.env.example`:

- **PowerShell:**
  ```powershell
  Copy-Item server/.env.example server/.env
  ```
- **Bash:**
  ```bash
  cp server/.env.example server/.env
  ```

Default `server/.env`:

```env
PORT=5000
DATABASE_URL=postgres://postgres:postgres@localhost:5432/freshbrew
JWT_SECRET="change-me-to-a-long-random-string"
JWT_EXPIRES_IN="8h"
OPEN_OWNER_SIGNUP=false
```

> **Port 5432 already in use?** Create a `.env` file in the repository root with `POSTGRES_PORT=5433` and update the port in `server/.env` (`DATABASE_URL=postgres://postgres:postgres@localhost:5433/freshbrew`). Both `.env` files are git-ignored.

### 2. Start PostgreSQL 16 (Docker Compose)

Schema and seed scripts run automatically on first container initialization:

```powershell
docker compose up -d
docker compose ps
```

Verify container `freshbrew_db` shows status `Up (healthy)`.

Reset the database and re-run schema & seed (deletes local data):

```powershell
docker compose down -v
docker compose up -d
```

### 2b. Without Docker: Use a Local PostgreSQL 16

If PostgreSQL 16 is installed on your machine and listening on port 5432 with user `postgres` / password `postgres` (the values in `server/.env`), create the database and load the schema and seed with `psql`. Run from the repository root; `psql` must be on your `PATH` (or call it by its full path, e.g. `C:\Program Files\PostgreSQL\16\bin\psql.exe`).

- **PowerShell:**
  ```powershell
  $env:PGPASSWORD = "postgres"
  psql -U postgres -c "CREATE DATABASE freshbrew"
  psql -U postgres -d freshbrew -v ON_ERROR_STOP=1 -f server/database/migrations/001_init_core_schema.sql
  psql -U postgres -d freshbrew -v ON_ERROR_STOP=1 -f server/database/migrations/003_staff_permissions.sql
  psql -U postgres -d freshbrew -v ON_ERROR_STOP=1 -f server/database/seeds/001_dev_seed.sql
  ```
- **Bash:**
  ```bash
  export PGPASSWORD=postgres
  psql -U postgres -c "CREATE DATABASE freshbrew"
  psql -U postgres -d freshbrew -v ON_ERROR_STOP=1 -f server/database/migrations/001_init_core_schema.sql
  psql -U postgres -d freshbrew -v ON_ERROR_STOP=1 -f server/database/migrations/003_staff_permissions.sql
  psql -U postgres -d freshbrew -v ON_ERROR_STOP=1 -f server/database/seeds/001_dev_seed.sql
  ```

If your user, password or port differ, update `DATABASE_URL` in `server/.env` to match. Skip step 3 below; the seed details and demo accounts in it still apply.

### 3. Run Database Migration Manually (If Needed)

If the volume was already created before adding `001_init_core_schema.sql`, apply the migration manually:

- **PowerShell:**
  ```powershell
  Get-Content -Raw server/database/migrations/001_init_core_schema.sql | docker compose exec -T postgres psql -v ON_ERROR_STOP=1 -U postgres -d freshbrew
  docker compose exec -T postgres psql -U postgres -d freshbrew -c "\dt"
  ```
- **Bash:**
  ```bash
  docker compose exec -T postgres psql -v ON_ERROR_STOP=1 -U postgres -d freshbrew < server/database/migrations/001_init_core_schema.sql
  docker compose exec -T postgres psql -U postgres -d freshbrew -c "\dt"
  ```

Expected tables: `users`, `categories`, `suppliers`, `units`, `inventory_items`, `stock_movements`.

#### Load Demo Seed Data Manually

After applying the migration, run the seed if the database volume already exists:

- **PowerShell:**
  ```powershell
  Get-Content -Raw server/database/seeds/001_dev_seed.sql | docker compose exec -T postgres psql -v ON_ERROR_STOP=1 -U postgres -d freshbrew
  ```
- **Bash:**
  ```bash
  docker compose exec -T postgres psql -v ON_ERROR_STOP=1 -U postgres -d freshbrew < server/database/seeds/001_dev_seed.sql
  ```

The seed can be run again safely. On a fresh database, it creates 2 users, 5 categories, 5 units, 4 suppliers, 12 inventory items (7 OK, 4 LOW, 1 OUT), and 20 stock movements across the last 7 days. Existing inventory items and their history are preserved on subsequent runs.

The default active `OWNER` (`owner@freshbrew.local`) has UUID `16000000-0000-4000-8000-000000000001` on a fresh database. If that email already belongs to an active owner, the seed reuses the existing UUID for `stock_movements.created_by`.

#### Demo Login Accounts

| Role | Email | Demo password |
| --- | --- | --- |
| OWNER | `owner@freshbrew.local` | `FreshBrewOwner123!` |
| STAFF | `staff@freshbrew.local` | `FreshBrewStaff123!` |

Use these local demo accounts with `POST /api/v1/auth/login` after setting `JWT_SECRET` in `server/.env`. The seed stores bcrypt hashes and fills missing passwords on existing active demo accounts with the matching role. Previously configured passwords are preserved.

#### Accounts and Roles

The app opens on `/login`. Every API route except `/health`, `/auth/login`, `/auth/signup-status` and `/auth/register` needs a signed-in user.

- **Owner:** `/signup` creates the owner and closes once the shop has one. The demo seed already has an owner, so set `OPEN_OWNER_SIGNUP=true` in `server/.env` to try the page (local use only: anyone could then become an owner).
- **Staff:** the owner adds, locks and resets staff accounts on the `/staff` page. Locking takes effect at once.

| Action | OWNER | STAFF |
| --- | --- | --- |
| View stock, history and dashboard | Yes | Yes |
| Stock in / out, adjust a stock count | Yes | Only with **Edit inventory** |
| Add, edit, delete ingredients | Yes | Only with **Edit inventory** |
| Manage suppliers | Yes | No |
| Manage staff accounts (add, rename, lock, new password) | Yes | No |

The owner turns **Edit inventory** on or off for each person on the `/staff` page. It is off by default.

Databases created before this feature need the migration once: run `server/database/migrations/003_staff_permissions.sql` the same way as `001_init_core_schema.sql` in step 3 (or 2b without Docker). It can run again safely.

To generate a replacement bcrypt hash for local development, run `node scripts/hash-password.js "<password>"` from `server/`.

### 4. Install Dependencies & Run Backend

```powershell
cd server
npm install
npm run dev
```

The API server runs at `http://localhost:5000` (check `http://localhost:5000/api/v1/health`).

### 5. Install Dependencies & Run Frontend

In a second terminal, create `client/.env` from `client/.env.example`, then start Vite:

- **PowerShell:**
  ```powershell
  Copy-Item client/.env.example client/.env
  cd client
  npm install
  npm run dev
  ```
- **Bash:**
  ```bash
  cp client/.env.example client/.env
  cd client
  npm install
  npm run dev
  ```

Open `http://localhost:5173`. `client/.env` chooses where the data comes from:

| Variable | Value | Meaning |
| --- | --- | --- |
| `VITE_USE_MOCK` | `true` (default) | Use in-browser mock data. No backend or database needed; changes reset on reload. |
| `VITE_USE_MOCK` | `false` | Call the real Express API. Start the backend (step 4) first. |
| `VITE_API_URL` | `http://localhost:5000/api/v1` | Backend base URL used when `VITE_USE_MOCK=false`. Change it if the backend runs on another port. |

Restart `npm run dev` after editing `client/.env`. Sign in at `/login` with a demo account from step 3.

### 6. Run Tests

Run from `server/` after `npm install`:

| Command | Runs | Needs PostgreSQL |
| --- | --- | --- |
| `npm run test:unit` | `tests/unit/`: stock status, weighted average cost, Joi schemas and mocked APIs | No |
| `npm run test:int` | `tests/integration/`: APIs, transactions, concurrency, soft delete and the demo flow | Yes |
| `npm test` | Everything | Yes |

For integration tests, start PostgreSQL 16 first (`docker compose up -d`, or your local PostgreSQL service) and create `server/.env` (step 1). The tests create and reset their own `freshbrew_test*` databases on the server from `TEST_DATABASE_URL`, or `DATABASE_URL` if it is not set, so demo data in `freshbrew` is not changed. The database user must be allowed to create databases.

To run one file, pass part of its name:

```powershell
npm test -- movements.int
```

## License

This project is licensed under the MIT License.
