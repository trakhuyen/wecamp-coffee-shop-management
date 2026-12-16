# WeCamp Capstone Project - Coffee Shop Management
# Backend

A RESTful backend service built with Node.js and Express.js. This server provides API endpoints, middleware handling, environment configuration, and a scalable project structure for future development.

## Tech Stack

- Node.js
- Express.js
- CORS
- dotenv
- Nodemon
- Git & GitHub

<details>
<summary> Project Structure </summary>

```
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
│   │   │   └── db.js                       # PostgreSQL Pool (pg) + parseFloat for NUMERIC
│   │   ├── middlewares/
│   │   │   ├── validate.js                 # Middleware to run Joi / express-validator
│   │   │   └── errorHandler.js             # Centralized error handling and standardized JSON error responses
│   │   ├── modules/                        # Bounded Contexts
│   │   │   ├── items/                      # Task #4 (CRUD) & Task #20 (Restock Alert)
│   │   │   │   ├── item.routes.js          # Routing + input validation schema
│   │   │   │   ├── item.controller.js      # Get req, call service, return JSON
│   │   │   │   └── item.service.js         # Business logic + SQL queries (CRUD, Soft delete, Low-stock)
│   │   │   ├── movements/                  # IN, OUT, ADJUST
│   │   │   │   ├── movement.routes.js
│   │   │   │   ├── movement.controller.js
│   │   │   │   └── movement.service.js     # Transaction BEGIN/COMMIT + FOR UPDATE + WAC
│   │   │   ├── dashboard/                  # Task #13 (Stats API: low stock, most used, stock value)
│   │   │   │   ├── dashboard.routes.js
│   │   │   │   ├── dashboard.controller.js
│   │   │   │   └── dashboard.service.js    # Summary analytics queries and 7/30-day trend charts
│   │   │   └── master-data/                # API to get Categories, Suppliers, Units
│   │   │       └── master.routes.js        # Merge routes and dropdown queries into one file
│   │   ├── utils/
│   │   │   ├── stockStatus.js              # Function computeStockStatus(currentStock, reorderLevel)
│   │   │   └── apiError.js                 # Custom Error class (400, 404, 409)
│   │   ├── app.js                          # Initialize Express, configure middleware, and register /api/v1 routes
│   │   └── server.js                       # Listen to PORT & test PostgreSQL connections
│   ├── tests/                              # Jest + Supertest test các luồng API chính
│   ├── .env.example
│   ├── package.json
│   └── package-lock.json
│
├── docs/                                   # Architecture & ERD
│   ├── erd-core.dbml                       # DBML schema for the 6 official tables
│   ├── erd-scalability.dbml                # DBML schema for 11 extended tables (Q&A support)
│   ├── database-architecture.md            # Database specification and business rule context for the team and Cursor
│   └── diagrams/                           # PNG/SVG (ERD, System Architecture, Data Flow)
│
├── docker-compose.yml                      # Configure local PostgreSQL 16 with automated migrations and seed data
├── .gitignore
├── LICENSE
├── README.md                               # Setup and local run guide (under 10 minutes)
└── Product Requirements & Specification.docx
```

</details>

## Getting Started

### Prerequisites

Make sure you have installed:

- Node.js (v20+ recommended)
- npm
- Git

### Installation

Clone the repository:

```bash
git clone https://github.com/your-username/your-repo.git
cd your-repo
```

Install dependencies:

```bash
npm install
```

Create a `.env` file in the project root:

```env
PORT=5000
```

## Running the Application

### Development Mode

```bash
npm run dev
```

### Production Mode

```bash
npm start
```

The API will be available at:

```text
http://localhost:5000
```

## Available Scripts

```bash
npm run dev
```

Starts the server using Nodemon.

```bash
npm start
```

Starts the server using Node.js.

## Environment Variables

| Variable | Description |
|-----------|-------------|
| PORT | Server port number |

Example:

```env
PORT=5000
```

## API Endpoints

## Architecture

The project follows a layered architecture:

```text
Route
 ↓
Controller
 ↓
Service
 ↓
Database
```

### Responsibilities

**Routes**
- Define API endpoints
- Forward requests to controllers

**Controllers**
- Handle HTTP requests and responses

**Services**
- Contain business logic

**Models**
- Define data schemas

**Middlewares**
- Authentication
- Validation
- Error handling
- Logging

## Git Workflow

```bash
git checkout -b feature/new-feature

git add .
git commit -m "Add new feature"

git push origin feature/new-feature
```

## Future Improvements

- JWT Authentication
- Password Hashing with bcrypt
- Request Validation
- File Uploads
- Redis Caching
- API Documentation (Swagger)
- Automated Testing
- Docker Support

## License

This project is licensed under the MIT License.