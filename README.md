# FreshBrew — Coffee Shop Inventory Management

Phase 1 MVP inventory management backend and frontend built with Node.js, Express 5, PostgreSQL 16 (via Docker Compose), and React.

## Tech Stack

- **Database:** PostgreSQL 16 (Docker Compose)
- **Backend (`server/`):** Node.js (v18+, ES Modules), Express 5, `pg` (node-postgres), `dotenv`, `cors`
- **Frontend (`client/`):** ReactJS

## Project Structure

```text
wecamp-coffee-shop-management/
├── docker-compose.yml                  # PostgreSQL 16 local container
├── docs/
│   ├── PROJECT_CONTEXT.md              # Architecture & technical specification
│   ├── erd-core.dbml                   # Phase 1: 6 core tables ERD
│   └── convention/                     # Branching, commits, code-style, testing, PR conventions
├── server/
│   ├── .env.example                    # Backend environment template
│   ├── database/
│   │   ├── migrations/
│   │   │   └── 001_init_core_schema.sql
│   │   └── seeds/
│   │       └── 001_dev_seed.sql
│   ├── src/
│   │   ├── app.js
│   │   ├── server.js
│   │   └── config/
│   │       └── db.js                   # pg Pool + NUMERIC (OID 1700) parser
│   └── tests/
│       └── integration/                # PostgreSQL integration tests
└── client/                             # React SPA
```

## Getting Started

### Prerequisites

- Node.js v18+ and npm
- Docker & Docker Compose
- Git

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
```

> **Port 5432 already in use?** Create a `.env` file in the repository root with `POSTGRES_PORT=5433` and update the port in `server/.env` (`DATABASE_URL=postgres://postgres:postgres@localhost:5433/freshbrew`). Both `.env` files are git-ignored.

### 2. Start PostgreSQL 16 (Docker Compose)

```powershell
docker compose up -d
docker compose ps
```

Verify container `freshbrew_db` shows status `Up (healthy)`.

Useful Docker commands:
- Stop container (keeps volume data): `docker compose down`
- Stop and wipe local database volume: `docker compose down -v`

### 3. Run Database Migration

Execute `001_init_core_schema.sql` against the running PostgreSQL 16 container:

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

### 4. Install Dependencies & Run Backend

```powershell
cd server
npm install
npm run dev
```

The API server runs at `http://localhost:5000`.

### 5. Run Integration Tests

Ensure PostgreSQL 16 is running (`docker compose up -d`). Integration tests automatically target a separate `freshbrew_test` database (or `TEST_DATABASE_URL` if set) so dev data is untouched:

```powershell
cd server
npm run test:int
```

## License

This project is licensed under the MIT License.
