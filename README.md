# Vaultora — Expense Tracker Dashboard

Vaultora is a personal expense tracking dashboard built as a CODTECH internship project.
It helps users record income and expenses, set monthly budgets, and view financial reports.

## Tech Stack
- Frontend: React, Vite, JavaScript, Tailwind CSS v4, React Router, Axios, Lucide React, Framer Motion
- Backend: Python, FastAPI, SQLAlchemy 2.x, PostgreSQL, Alembic, Pydantic v2
- Auth: JWT access tokens (15 min) + Argon2 password hashing

## Project Structure
- `client/` — React + Vite frontend
- `server/` — FastAPI backend
- `server/tests/` — Backend integration tests (use `vaultora_test_db`)

## Setup

### Backend
```bash
cd server
python -m pip install -r requirements-dev.txt
cp ../.env.example .env
# edit .env with your database credentials and a strong SECRET_KEY
python -m alembic upgrade head
uvicorn main:app --reload
```

### Frontend
```bash
cd client
npm install
npm run dev
```

## API Endpoints
- `GET /api/v1/health` — Health check
- `POST /api/v1/auth/register` — Create an account (also creates default categories)
- `POST /api/v1/auth/login` — Sign in and receive a JWT access token
- `GET /api/v1/auth/me` — Current user (requires `Authorization: Bearer <token>`)
- `GET /api/v1/categories` — List the current user's categories (optional `?type=EXPENSE|INCOME`)
- `POST /api/v1/categories` — Create a custom category
- `GET /api/v1/categories/{category_id}` — Get one category
- `PATCH /api/v1/categories/{category_id}` — Rename or retype a custom category
- `DELETE /api/v1/categories/{category_id}` — Delete a custom category

All category endpoints require `Authorization: Bearer <token>`.

## Categories
- New users receive 17 user-owned default categories: 11 expense and 6 income.
- Existing users were backfilled by the migration and can be seeded again safely.
- Default categories cannot be edited or deleted. Custom categories can be.
- Category names are unique per user and type, ignoring case.

## Tests and Checks
```bash
# Backend (uses vaultora_test_db, never vaultora_dev_db)
cd server
python -m pytest
python -m ruff check .

# Frontend
cd client
npm test
npm run lint
npm run build
```

## Status
Stage 3 — Categories & Default Categories complete.
