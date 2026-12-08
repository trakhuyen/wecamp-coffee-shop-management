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

## Project Structure

```text
src/
├── config/
├── controllers/
├── middlewares/
├── models/
├── routes/
├── services/
├── app.js
└── server.js

tests/

.env
.gitignore
package.json
README.md
```

## Getting Started

### Prerequisites

Make sure you have installed:

- Node.js (v18+ recommended)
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