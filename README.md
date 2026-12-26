# Roshan Pit

Roshan Pit is a Dota 2 match analytics ETL pipeline and web dashboard. It extracts match history from the [OpenDota API](https://www.opendota.com/), loads normalized records into PostgreSQL, runs SQL performance aggregations, and serves a FastAPI backend alongside a React and TypeScript interface.

Open the live application at [roshanpit.vercel.app](https://roshanpit.vercel.app).

## Architecture

Every dashboard view reads from PostgreSQL after on-demand account synchronization:

```text
OpenDota REST API
  -> Retry-aware extraction and hero constant sync (src/api.py, src/heroes.py)
  -> Batched PostgreSQL upserts behind per-account locks (src/load.py, src/database.py)
  -> Parameterized SQL analytics and window functions (src/queries.py, sql/)
  -> Typed FastAPI REST API with readiness probe and CORS (src/server.py)
  -> React 19 + TypeScript dashboard with URL state sync (frontend/src/)
```

`database.ensure_schema()` initializes four tables from `sql/schema.sql`:

- `player_matches` stores match records keyed on `(account_id, match_id)` with composite index `idx_player_matches_account_time` on `(account_id, start_time DESC)`.
- `heroes` caches localized hero names, Patch 7.42a primary attributes, and portrait URLs from OpenDota `/api/constants/heroes` with a 24-hour TTL.
- `player_syncs` records per-account sync timestamps, synced counts, and fetch windows.
- `player_profiles` caches Steam persona name, avatar, profile URL, and Valve `rank_tier` medal data refreshed on a 24-hour TTL.

## Key capabilities

- Team-aware win calculation across SQL and Python analytics using `((player_slot < 128 AND radiant_win = TRUE) OR (player_slot >= 128 AND radiant_win = FALSE))`.
- Idempotent batched ingestion via `ON CONFLICT (account_id, match_id) DO UPDATE` with `COALESCE` backfilling and atomic `RETURNING (xmax = 0)` insert counting.
- Per-account `threading.Lock` synchronization and a thread-safe `LifoQueue` PostgreSQL connection pool supporting both `DATABASE_URL` URIs and individual `DB_*` parameters.
- SQL allowlist enforcement via `HERO_SORT_ORDER_SQL`, `MATCH_SORT_ORDER_SQL`, and `QUEUE_MODE_FILTERS` with `%s` parameter binding across all filters, date bounds, and IANA timezones.
- Official Valve `rank_tier` medal display paired with Glicko MMR bracket ranges instead of OpenDota `mmr_estimate`.
- Four dashboard tabs for `Overview`, `Heroes`, `Matches`, and `Insights`, backed by saved-account history with undo in `localStorage`, persona or numeric Friend ID and Steam64 search, and `AbortController` request cancellation.

## API endpoints

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/health` | Returns process liveness status without touching PostgreSQL. |
| `GET` | `/health/ready` | Executes `SELECT 1` against PostgreSQL and returns `503` if unavailable. |
| `GET` | `/api/players/search` | Searches public OpenDota player profiles by persona name. |
| `POST` | `/api/players/{account_id}/sync` | Paginates OpenDota match history, upserts matches, and refreshes profile metadata. |
| `GET` | `/api/players/{account_id}/summary` | Returns 20-match and 7-day summaries, qualifying top hero, and sync state. |
| `GET` | `/api/players/{account_id}/trends` | Returns UTC win-rate trends bucketed by day for 14 days or fewer, or by week via `DATE_TRUNC`. |
| `GET` | `/api/players/{account_id}/heroes` | Returns per-hero matches, win rate, KDA, and `net_wins` across custom or preset windows. |
| `GET` | `/api/players/{account_id}/matches` | Returns paginated, filterable, sortable match history joined with hero metadata. |
| `GET` | `/api/players/{account_id}/insights` | Returns up to five SQL-backed Overview insight cards, including full-history `LAG()` tilt splits. |
| `GET` | `/api/players/{account_id}/insights/breakdown` | Returns 90-day activity calendar, time-of-day, pace, lobby, streak, climbers, and trap breakdowns in the caller IANA timezone. |

Interactive OpenAPI documentation is served at `/docs` while FastAPI is running. Open `/` for the search-first landing view, or open `/?account=909467283` to load test account `909467283` directly.

## Project structure

Run `git ls-files` at the repository root to regenerate the full tracked file list:

- `.github/workflows/ci.yml` runs backend compile checks, `pytest`, TypeScript checks, `oxlint`, and production Vite builds on pushes and pull requests targeting `main`.
- `sql/` holds `schema.sql` plus standalone analysis queries in `player_performance.sql`, `daily_performance.sql`, and `weekly_performance.sql`.
- `src/` holds the ETL pipeline, OpenDota HTTP client, connection pool, parameterized SQL queries, and FastAPI server.
- `tests/` contains 50 unit and contract tests covering SQL rules, connection pooling, matches pagination, insights breakdowns, readiness probes, Vercel packaging, and CORS.
- `vercel.json` configures Vercel Services so the `frontend/` Vite build and `src/` FastAPI service share one domain.
- `frontend/` holds the React 19, TypeScript, Vite, and `Roshan Pit` CSS design system with zero third-party UI or charting libraries.

## Prerequisites

- Python 3.13 or newer. `requirements.txt` pins `fastapi`, `psycopg[binary]`, `uvicorn[standard]`, `requests`, `python-dotenv`, `tzdata`, `httpx`, and `pytest`.
- PostgreSQL 14 or newer.
- Node.js 20.19 or newer, or 22.12 or newer, with npm.

## Local setup

1. Clone the repository and open the project directory.

```bash
git clone https://github.com/Jbpm3/dota2-match-analytics-etl-pipeline.git
cd dota2-match-analytics-etl-pipeline
```

2. Create a Python virtual environment and install pinned backend dependencies.

Windows PowerShell:

```powershell
py -m venv .venv
.\.venv\Scripts\python.exe -m pip install --upgrade pip
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
```

macOS and Linux:

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install --upgrade pip
python -m pip install -r requirements.txt
```

3. Create a PostgreSQL database named `dota_analytics` and set connection variables using [.env.example](.env.example). Provide either `DATABASE_URL` or the five `DB_*` variables. When `DATABASE_URL` is empty, `DB_PASSWORD` is required. Set `CORS_ORIGINS` if the frontend runs on another origin.

Windows PowerShell:

```powershell
$env:DB_HOST = "localhost"
$env:DB_PORT = "5432"
$env:DB_NAME = "dota_analytics"
$env:DB_USER = "postgres"
$env:DB_PASSWORD = "your_postgres_password"
```

macOS and Linux:

```bash
export DB_HOST="localhost"
export DB_PORT="5432"
export DB_NAME="dota_analytics"
export DB_USER="postgres"
export DB_PASSWORD="your_postgres_password"
```

`ensure_schema()` creates all four tables automatically on FastAPI startup or CLI ETL execution, or you can run `sql/schema.sql` directly.

## Running the application

### Start the FastAPI backend

```powershell
.\.venv\Scripts\python.exe -m uvicorn server:app --app-dir src --host 127.0.0.1 --port 8000 --reload
```

Check `http://127.0.0.1:8000/health` for process liveness, `http://127.0.0.1:8000/health/ready` for PostgreSQL readiness, and `http://127.0.0.1:8000/docs` for Swagger UI.

### Start the React dashboard

In a second terminal, install frontend packages and launch the Vite development server:

```bash
cd frontend
npm ci
npm run dev
```

Open `http://localhost:5173`. Vite proxies `/api` requests to `http://127.0.0.1:8000` locally. For separated production builds, configure `VITE_API_BASE_URL` using [frontend/.env.example](frontend/.env.example).

### Run the standalone CLI ETL script

```powershell
.\.venv\Scripts\python.exe src/main.py
```

## Deployment

Roshan Pit deploys to Vercel using [vercel.json](vercel.json) Services so the React build and FastAPI backend share one domain at [roshanpit.vercel.app](https://roshanpit.vercel.app):

- `frontend` builds `frontend/` with Vite and rewrites SPA routes to `/index.html`.
- `backend` serves `src/server.py` with runtime pins in `src/requirements.txt`, an embedded schema fallback in `src/database.py`, and ordered top-level rewrites for `/api/*`, `/health`, `/health/*`, `/docs`, and `/openapi.json`.
- Neon PostgreSQL supplies `DATABASE_URL` across Vercel environments. The connection pool recycles idle connections after `240` seconds so pooled sockets do not stay open past Neon scale-to-zero timeouts.

## Verification and CI

GitHub Actions executes these checks on every push and pull request targeting `main`:

```powershell
.\.venv\Scripts\python.exe -m py_compile src/analytics.py src/api.py src/database.py src/display.py src/extract.py src/heroes.py src/load.py src/main.py src/queries.py src/server.py
.\.venv\Scripts\python.exe -m pytest -v
```

```bash
cd frontend
npx tsc --noEmit
npm run lint
npm run build
```
