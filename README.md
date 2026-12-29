# Vaultora — Personal Expense Tracker Dashboard

Vaultora is a full-stack personal finance web application built with React and FastAPI.
Users can record income and expenses, set monthly budgets, and review reports in a
responsive dashboard. It was developed as a CODTECH internship project.

## Internship Information

- **Intern ID:** CIS1077
- **Full Name:** Bhargavi Keche
- **No. of Weeks:** 4 Weeks
- **Project Name:** Vaultora – Expense Tracker
- **Project Scope:** A full-stack personal finance management application for tracking income, expenses, budgets, transactions, and financial analytics, with authentication, category management, reporting, and CSV exports.

## Project overview

Vaultora gives each user a private workspace for their finances:

- **Transactions** — record income and expenses with amount, currency (INR or USD), date,
  description, and category. Filter, edit, and delete entries.
- **Budgets** — set a monthly spending limit per expense category and track progress
  against recorded expenses.
- **Dashboard** — view net balance, income, and expenses per currency, an income vs.
  expense trend chart, a category breakdown, a budget overview, and recent transactions.
- **Reports** — filter by date range and currency, then review totals, income vs.
  expenses, category breakdowns, and monthly summaries. Export each report to CSV.
- **Categories** — use the 17 default categories created at registration (11 expense,
  6 income) or add custom ones.

The frontend is a single-page application served by Vite. The backend is a REST API
built with FastAPI and backed by PostgreSQL. Amounts are stored as `Decimal` values.
Currencies are reported separately and never combined.

## Key features

### Authentication

- Registration with name, email, and password (minimum 8 characters).
- Login returns a JWT access token with a 15-minute expiry.
- Passwords are hashed with Argon2.
- Emails are trimmed and lowercased before storage and lookup.
- Protected routes and API calls require a valid bearer token.

### Categories

- Every new user receives 11 default expense categories and 6 default income categories.
- Custom categories support create, read, update, and delete.
- Default categories cannot be edited or deleted.
- Category names are unique per user and type (case-insensitive).
- Filter by type with `?type=EXPENSE` or `?type=INCOME`.

### Transactions

- Create, read, update, and delete income and expense entries.
- Fields: category, type, amount, currency, date, and optional description.
- List filters: type, category, date range, and currency; search by description.
- Summaries are grouped by currency.

### Budgets

- Monthly limits per expense category and currency.
- Budget overview with total budgeted, total spent, remaining, and overall utilization.
- Status badges: **On Track**, **Near Limit**, and **Over Budget**.
- Animated progress bars and month/year navigation.

### Dashboard

- Summary cards for net balance, total income, and total expenses per currency.
- Period filter (this month, last month, last 3 months, this year, or custom range).
- Income vs. expenses trend chart and category breakdown chart.
- Budget overview with progress bars and a recent transactions list.
- Animated value counters and staggered section entrances.

### Reports and exports

- Report summary, income vs. expenses, category breakdown, and monthly summary.
- Shared date-range and currency filters across every report.
- CSV export for each report (summary, income vs. expenses, category breakdown,
  monthly summary).

### Interface and accessibility

- Responsive layouts checked at 1440×900, 1024×768, 768×1024, 390×844, and 360×740.
- Editorial typography (Fraunces + Inter) and a consistent light theme.
- Shared Framer Motion animation system, including page transitions, row and card
  entrances, and dialog entrances and exits.
- Respect for `prefers-reduced-motion`.
- Keyboard focus rings, focus trap in dialogs, Escape to close, and focus restore to
  the trigger element.
- Loading, empty, and error states, plus inline form validation messages.
- Mobile navigation with a scroll hint fade.

## Application screenshots

Screenshots were captured from the application using a test account.

### Dashboard

![Vaultora dashboard showing net balance cards, income vs. expenses chart, category breakdown, and budget overview](screenshots/dashboard.png)

### Transactions

![Transactions page with per-currency summaries, filters, and the transaction table](screenshots/transactions.png)

### Budget management

![Budgets page with monthly overview, utilization bars, and per-category budget cards](screenshots/budgets.png)

### Categories

![Categories page listing default and custom expense and income categories](screenshots/categories.png)

### Reports and analytics

![Reports page with date and currency filters, summary totals, and charts](screenshots/reports.png)

### Authentication

![Vaultora sign-in page with the welcome panel and login form](screenshots/login.png)

### Mobile responsiveness

Dashboard at 390×844:

![Mobile dashboard showing the summary card and balance values](screenshots/dashboard-mobile.png)

Reports at 390×844:

![Mobile reports page showing filters and summary cards](screenshots/reports-mobile.png)

## Technology stack

### Frontend (`client/`)

| Area | Technology |
|------|------------|
| UI | React 19, JavaScript (JSX), Vite 8 |
| Styling | Tailwind CSS v4 (`@tailwindcss/vite`) |
| Routing | React Router 7 |
| HTTP | Axios |
| Charts | Recharts |
| Icons | Lucide React |
| Animation | Framer Motion |
| Testing | Vitest, Testing Library, jsdom |
| Linting | Oxlint |

### Backend (`server/`)

| Area | Technology |
|------|------------|
| Language | Python 3.11+ |
| Framework | FastAPI, Uvicorn |
| Database | PostgreSQL, SQLAlchemy 2, psycopg 3 |
| Migrations | Alembic |
| Validation | Pydantic v2, pydantic-settings |
| Auth | PyJWT (HS256), passlib with Argon2 |
| Testing | pytest, httpx |
| Linting | Ruff |

## Architecture and project structure

Request flow: React SPA → Axios (`VITE_API_BASE_URL`) → FastAPI (`/api/v1`) → service
layer → SQLAlchemy models → PostgreSQL.

- The backend uses routers → services → models/schemas. Business logic lives in
  `server/app/services/`.
- Every category, transaction, and budget query is scoped to the authenticated user.
- The frontend stores the JWT in `localStorage` and attaches it as a bearer token.
  A `401` response clears the token and returns the user to the login screen.

```text
vaultora-expense-tracker/
├── client/                       # React + Vite frontend
│   ├── src/
│   │   ├── components/           # Layout, dialogs, form fields, animated helpers
│   │   ├── contexts/             # Auth context
│   │   ├── hooks/                # Auth and modal behaviour hooks
│   │   ├── lib/                  # Formatting, validation, chart theme, motion
│   │   ├── pages/                # Dashboard, Transactions, Budgets, Categories,
│   │   │                         # Reports, Login, Register
│   │   ├── services/             # Axios API clients
│   │   └── test/                 # Vitest setup
│   ├── .env.example
│   ├── package.json
│   └── vite.config.js
├── server/                       # FastAPI backend
│   ├── app/
│   │   ├── api/v1/               # Route handlers
│   │   ├── core/                 # Settings, database session, security
│   │   ├── models/               # SQLAlchemy models
│   │   ├── schemas/              # Pydantic schemas
│   │   └── services/             # Business logic and CSV generation
│   ├── main.py                   # FastAPI app entry point
│   ├── migrations/               # Alembic environment and versions
│   ├── scripts/seed_demo.py      # Optional idempotent demo seed script
│   ├── tests/                    # Backend integration tests
│   ├── alembic.ini
│   ├── pyproject.toml
│   ├── requirements.txt
│   └── requirements-dev.txt
├── screenshots/                  # README screenshots
├── .env.example                  # Combined environment template
└── README.md
```

### API overview

All routes are prefixed with `/api/v1`. Routes marked **auth** require
`Authorization: Bearer <token>`.

| Method | Path | Notes |
|--------|------|-------|
| GET | `/health` | Service health check |
| POST | `/auth/register` | Create account and default categories |
| POST | `/auth/login` | Return JWT access token |
| GET | `/auth/me` | Current user (**auth**) |
| GET, POST | `/categories` | List (optional `?type=`) or create (**auth**) |
| GET, PATCH, DELETE | `/categories/{id}` | Read, update, or delete a custom category (**auth**) |
| GET, POST | `/transactions` | List with filters or create (**auth**) |
| GET, PATCH, DELETE | `/transactions/{id}` | Read, update, or delete (**auth**) |
| GET | `/transactions/summary` | Totals per currency (**auth**) |
| GET, POST | `/budgets` | List (optional `month`/`year`) or create (**auth**) |
| GET, PATCH, DELETE | `/budgets/{id}` | Read, update, or delete (**auth**) |
| GET | `/dashboard/overview` | Balance, income, and expense totals (**auth**) |
| GET | `/dashboard/trends` | Income vs. expenses over time (**auth**) |
| GET | `/dashboard/category-breakdown` | Expenses grouped by category (**auth**) |
| GET | `/dashboard/recent-transactions` | Latest transactions (**auth**) |
| GET | `/dashboard/budget-overview` | Budget progress and status counts (**auth**) |
| GET | `/reports/summary` | Report totals (**auth**) |
| GET | `/reports/income-vs-expense` | Period comparison (**auth**) |
| GET | `/reports/category-breakdown` | Category report (**auth**) |
| GET | `/reports/monthly` | Monthly summary (**auth**) |
| GET | `/reports/{report}/export.csv` | CSV export for each report (**auth**) |

## Prerequisites

- Python 3.11 or newer.
- Node.js 20.19 or newer (or 22.12+) with npm, as required by Vite 8.
- PostgreSQL 14 or newer.
- Git.

## Local installation and setup

Commands below use Windows PowerShell. Run the backend commands from `server/` and the
frontend commands from `client/`.

1. Clone the repository and enter the project folder:

   ```powershell
   git clone <repository-url>
   cd vaultora-expense-tracker
   ```

2. Create the backend virtual environment and install dependencies:

   ```powershell
   cd server
   python -m venv .venv
   .\.venv\Scripts\Activate.ps1
   python -m pip install -r requirements-dev.txt
   ```

   Use `requirements.txt` instead of `requirements-dev.txt` if you do not need the
   test and lint tools.

3. Create the backend environment file from the template and fill in your own
   database URL and secret key:

   ```powershell
   Copy-Item ..\.env.example .env
   ```

   Edit `server\.env`: remove the `[TEMPLATE]` line and the frontend section, then set
   your own `DATABASE_URL` and a long random `SECRET_KEY`. Do not reuse the placeholder
   value. See [Environment variables](#environment-variables).

4. Install the frontend dependencies:

   ```powershell
   cd ..\client
   npm install
   Copy-Item .env.example .env.local
   ```

   Adjust `VITE_API_BASE_URL` in `client/.env.local` only if your API does not run at
   `http://localhost:8000`.

## Environment variables

The backend reads `.env` from the directory where the server starts (`server/.env`).
The frontend reads `client/.env.local` through Vite.

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `DATABASE_URL` | Yes | Local PostgreSQL URL in code | SQLAlchemy URL for the development database. Uses the psycopg 3 driver (`postgresql+psycopg://`). |
| `SECRET_KEY` | Yes | Placeholder value | Secret key used to sign JWTs. Set a long random value for any real use. |
| `DEBUG` | No | `False` | FastAPI debug mode. |
| `CORS_ORIGINS` | No | `http://localhost:5173` | Comma-separated list of allowed frontend origins. Add `http://localhost:5174` if Vite uses that port. |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | No | `15` | JWT expiry in minutes. |
| `VITE_API_BASE_URL` | Client | `http://localhost:8000` | Base URL of the FastAPI server. |
| `VAULTORA_DEMO_PASSWORD` | Seed only | — | Password for the demo account when running `scripts/seed_demo.py`. Never commit it. |

Example `server/.env` (replace the placeholders with your own values):

```dotenv
DATABASE_URL=postgresql+psycopg://<user>:<password>@localhost:5432/vaultora_dev_db
SECRET_KEY=<long-random-string>
DEBUG=False
CORS_ORIGINS=http://localhost:5173,http://localhost:5174
ACCESS_TOKEN_EXPIRE_MINUTES=15
```

The JWT algorithm is fixed to `HS256` in `server/app/core/security.py`.

## Database setup and migrations

1. Create the development and test databases:

   ```sql
   CREATE DATABASE vaultora_dev_db;
   CREATE DATABASE vaultora_test_db;
   ```

2. Point `DATABASE_URL` in `server/.env` at `vaultora_dev_db`.

3. Apply migrations from the `server/` directory:

   ```powershell
   cd server
   python -m alembic upgrade head
   ```

   The migration chain creates the `users`, `categories`, `transactions`, and
   `budgets` tables. Alembic reads `DATABASE_URL` from the same settings object.

4. Optional demo data: the seed script creates or reuses a dedicated demo account with
   the default categories, 50 sample transactions, and 8 budgets. It is idempotent and
   only writes rows linked to that demo user. It requires
   `VAULTORA_DEMO_PASSWORD` in the environment:

   ```powershell
   $env:VAULTORA_DEMO_PASSWORD = "<your-strong-password>"
   python scripts\seed_demo.py
   ```

   Do not commit the password or put it in `server/.env`.

The test suite creates and drops its own tables in `vaultora_test_db`. It derives that
database name from `DATABASE_URL` and refuses to run unless the target database name
ends with `_test_db`.

## Running the backend and frontend

### Backend

From `server/` with the virtual environment active:

```powershell
python -m uvicorn main:app --reload --host 127.0.0.1 --port 8000
```

- API base: `http://127.0.0.1:8000/api/v1`
- Interactive API docs: `http://127.0.0.1:8000/docs`
- Health check: `http://127.0.0.1:8000/api/v1/health`

### Frontend

From `client/` in a second terminal:

```powershell
npm run dev
```

Open `http://localhost:5173`. Make sure this origin is listed in `CORS_ORIGINS`.
If Vite starts on another port, add that origin to `CORS_ORIGINS`.

For a production build:

```powershell
npm run build
npm run preview
```

## Testing and quality checks

### Backend

Requires a running PostgreSQL server and the `vaultora_test_db` database.

```powershell
cd server
python -m pytest
python -m ruff check .
```

pytest uses `vaultora_test_db`, never the development database. Ruff uses the rules
configured in `server/pyproject.toml`.

### Frontend

```powershell
cd client
npm test
npm run lint
npm run build
```

- `npm test` runs Vitest once (`npm run test:watch` for watch mode).
- `npm run lint` runs Oxlint with the configuration in `client/.oxlintrc.json`.
- `npm run build` produces the production bundle in `client/dist/`.

Current results at the time of writing:

| Check | Result |
|-------|--------|
| Backend tests (pytest) | 105 passed |
| Ruff | All checks passed |
| Frontend tests (Vitest) | 93 passed in 13 files |
| Oxlint | 0 warnings, 0 errors |
| Frontend production build | Succeeded |

Browser checks at 1440×900, 768×1024, 390×844, and 360×740 confirmed no horizontal
overflow and no console errors on all five application pages.

## Security considerations

- **Password storage:** passwords are hashed with Argon2 through passlib. Plain-text
  passwords and hashes are never returned by the API.
- **JWT access tokens:** signed with `SECRET_KEY` using HS256 and expire after 15
  minutes by default. Only the token subject (user ID) and timestamps are stored in
  the payload.
- **User isolation:** all category, transaction, budget, dashboard, and report queries
  filter by the authenticated user's ID.
- **Client token handling:** the token is kept in `localStorage` and sent in the
  `Authorization` header. On any `401` response, the client clears it and signs the
  user out. Because tokens are stored in `localStorage`, a strict Content Security
  Policy is recommended.
- **Exact money values:** amounts use `Decimal` in the database and backend
  calculations.
- **CSV exports:** exports are generated on the server from the authenticated user's
  data and returned as file attachments.
- **Demo seed:** the demo password comes only from `VAULTORA_DEMO_PASSWORD`. It is not
  hardcoded, logged, or stored in the repository.
- **Secrets:** keep `server/.env` and `client/.env.local` out of version control. Both
  are ignored by `.gitignore`. The template `.env.example` contains placeholders only.

## Project status

**Completed.** All planned features are implemented and covered by automated tests:

- Authentication, categories, transactions, budgets, dashboard, reports, and CSV
  exports.
- Responsive UI with the animation system, reduced-motion support, and keyboard
  accessible dialogs.
- Backend integration tests, frontend component tests, linting, and a production
  build that passes.

**Current limitations:**

- Access tokens last 15 minutes with no refresh token, so users sign in again after
  expiry.
- There is no password reset, email verification, or multi-factor login.
- CSV export is available for reports only, not for the transactions table.
- The interface and currency list support INR and USD only.

**Future enhancements:**

- Optional user-selectable dark theme.

**Repository note:** QA screenshots, scripts, and JSON reports used during development
are excluded from version control by `.gitignore`. The `screenshots/` folder holds the
images used in this README.

This project was created for the CODTECH internship program.
