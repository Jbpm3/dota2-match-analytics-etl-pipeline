# Dota 2 Match Analytics ETL Pipeline

A personal Dota 2 analytics application that extracts match history from the [OpenDota API](https://www.opendota.com/), loads records into PostgreSQL with duplicate prevention, runs SQL performance queries, and serves a FastAPI backend and React TypeScript dashboard.

## Architecture

```text
OpenDota REST API
  -> Python paginated extraction (src/api.py, src/heroes.py)
  -> Idempotent PostgreSQL load (src/load.py -> public.player_matches)
  -> SQL analytics (sql/player_performance.sql, daily_performance.sql, weekly_performance.sql)
  -> FastAPI REST API (src/server.py)
  -> React + TypeScript dashboard (frontend/)
```

Note on current data sources: `GET /api/players/{account_id}/summary` currently queries OpenDota directly, while `GET /api/players/{account_id}/heroes` queries PostgreSQL. Unifying all endpoints on PostgreSQL with an on-demand sync endpoint is the next milestone.

## Current features

### Data extraction and PostgreSQL storage

- Paginates OpenDota player match history in batches of up to 100 matches across 7-day and 90-day windows.
- Stores match records in `public.player_matches` using a composite primary key on `(account_id, match_id)`.
- Prevents duplicate rows on repeated runs with `ON CONFLICT (account_id, match_id) DO NOTHING`.
- Calculates team-aware player wins using `(player_slot < 128 AND radiant_win = TRUE) OR (player_slot >= 128 AND radiant_win = FALSE)`.

### SQL analytics

The `sql/` directory contains reusable schema and analysis queries:

- `sql/schema.sql`: creates the `player_matches` table and primary key.
- `sql/player_performance.sql`: matches played, wins, losses, and win rate by hero using a CTE.
- `sql/daily_performance.sql`: daily match counts, wins, losses, and win rate.
- `sql/weekly_performance.sql`: weekly match counts, wins, losses, and win rate with `DATE_TRUNC`.

The standalone SQL scripts default to account ID `909467283`. Update the `account_id` filter before running them manually for another account.

### FastAPI endpoints

| Method | Endpoint | Description | Current source |
| --- | --- | --- | --- |
| `GET` | `/health` | Returns API health status. | FastAPI |
| `GET` | `/api/players/{account_id}/summary` | Returns recent 20-match count and win rate, 7-day count and win rate, and the top qualifying weekly hero. | OpenDota API |
| `GET` | `/api/players/{account_id}/heroes` | Returns per-hero matches played, wins, losses, and win rate. | PostgreSQL |

Interactive OpenAPI documentation is available at `/docs` while the server is running.

### React and TypeScript dashboard

The `frontend/` application uses React 19, TypeScript, Vite, and a custom dark CSS token system (`Roshan Pit` in `frontend/src/index.css`):

- Unified responsive topbar pairing primary navigation tabs with inline Dota 2 account ID search.
- Summary KPI cards for recent matches, recent win rate, 7-day matches, and 7-day win rate with semantic win and loss colors and tabular numerals.
- Best Hero This Week highlight card with hero portrait fallback handling and a 3-match weekly qualifier.
- Request cancellation via `AbortController`, runtime API response validation, skeleton loading states, and accessible `role="alert"` error feedback.

## Technology stack

- **Backend and ETL:** Python, FastAPI, Uvicorn, Requests, Psycopg 3
- **Database and analytics:** PostgreSQL, SQL
- **Frontend:** React, TypeScript, Vite, CSS custom properties, oxlint
- **Data source:** OpenDota REST API

## Project structure

```text
.
├── frontend/
│   ├── index.html
│   ├── package.json
│   ├── vite.config.js
│   └── src/
│       ├── components/
│       │   ├── dashboard/
│       │   │   ├── BestHeroCard.tsx
│       │   │   └── StatCard.tsx
│       │   └── layout/
│       │       ├── Navbar.tsx
│       │       └── PlayerSearch.tsx
│       ├── pages/
│       │   └── Overview.tsx
│       ├── types/
│       │   └── player.ts
│       ├── App.css
│       ├── App.tsx
│       ├── index.css
│       └── main.tsx
├── sql/
│   ├── daily_performance.sql
│   ├── player_performance.sql
│   ├── schema.sql
│   └── weekly_performance.sql
├── src/
│   ├── analytics.py
│   ├── api.py
│   ├── database.py
│   ├── display.py
│   ├── extract.py
│   ├── heroes.py
│   ├── load.py
│   ├── main.py
│   └── server.py
├── requirements.txt
└── README.md
```

## Prerequisites

- Python 3
- PostgreSQL
- Node.js `20.19+` or `22.12+`
- npm

## Setup

### 1. Clone the repository

```bash
git clone https://github.com/Jbpm3/dota2-match-analytics-etl-pipeline.git
cd dota2-match-analytics-etl-pipeline
```

### 2. Create the Python virtual environment

**Windows PowerShell**

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install --upgrade pip
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m pip install fastapi uvicorn
```

**macOS and Linux**

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install --upgrade pip
python -m pip install -r requirements.txt
python -m pip install fastapi uvicorn
```

### 3. Initialize PostgreSQL

Create a database named `dota_analytics`, then execute `sql/schema.sql`.

Set the database environment variables before running the ETL script or FastAPI server. Do not commit database passwords to the repository.

**Windows PowerShell**

```powershell
$env:DB_HOST = "localhost"
$env:DB_USER = "postgres"
$env:DB_PASSWORD = "your_postgres_password"
```

**macOS and Linux**

```bash
export DB_HOST="localhost"
export DB_USER="postgres"
export DB_PASSWORD="your_postgres_password"
```

## Running the project

### Run the ETL pipeline and console report

```powershell
.\.venv\Scripts\python.exe src/main.py
```

### Run the FastAPI server

```powershell
.\.venv\Scripts\python.exe -m uvicorn server:app --app-dir src --host 127.0.0.1 --port 8000 --reload
```

Verify the server at `http://127.0.0.1:8000/health` and inspect endpoints at `http://127.0.0.1:8000/docs`.

### Run the React dashboard

In a second terminal:

```bash
cd frontend
npm ci
npm run dev
```

Enter a numeric Dota 2 account ID in the topbar search input and select **Analyze**.

### Verify frontend checks

```bash
cd frontend
npx tsc --noEmit
npm run lint
npm run build
```

## Roadmap

1. Unify all dashboard endpoints on PostgreSQL with batched ETL loading, cached hero metadata, a `POST /api/players/{account_id}/sync` route, weekly trend series, and SQL window-function insights.
2. Add the weekly win-rate trend chart, weekly top heroes ranked by win rate, and evidence-backed insights panel to the Overview page.
3. Build the Heroes, Matches, and Insights views with extracted API client helpers.
4. Add `pytest` coverage, GitHub Actions CI, and a deployed demo with a seeded account.
