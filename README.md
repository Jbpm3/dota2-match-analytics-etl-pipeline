# Dota 2 Match Analytics ETL Pipeline

A personal Dota 2 analytics project that collects match data from the [OpenDota API](https://www.opendota.com/), processes player performance statistics with Python and SQL, stores match history in PostgreSQL, and exposes selected analytics through FastAPI and a React dashboard.

The goal is to make a player's match history and performance easier to review from a browser, without needing to launch the Dota 2 client.

## Current features

### Data extraction and processing

- Retrieve a player's match history from OpenDota.
- Paginate through match history in batches of up to 100 records.
- Calculate match results, win rates, hero statistics, and recent performance with Python.
- Retrieve hero names and hero images for display.
- Fetch an individual match and print its duration, teams, hero IDs, and player K/D/A statistics.

### PostgreSQL storage

- Store player match records in PostgreSQL.
- Use `(account_id, match_id)` as the composite primary key.
- Prevent duplicate records with `ON CONFLICT (account_id, match_id) DO NOTHING`.
- Persist the fields currently used by the pipeline: account ID, match ID, hero ID, player slot, match winner, start time, and duration.

### SQL analytics

The `sql/` directory contains queries for:

- `player_performance.sql` — matches played, wins, losses, and win rate by hero.
- `daily_performance.sql` — daily match counts, wins, losses, and win rate.
- `weekly_performance.sql` — weekly match counts, wins, losses, and win rate.

These SQL files are currently example analyses for account ID `909467283`. Change the `account_id` value in each query before running it for another player. The API's hero-performance endpoint accepts the account ID as a request parameter.

### FastAPI

| Method | Endpoint | Description | Data source |
| --- | --- | --- | --- |
| `GET` | `/health` | Returns the API health status. | FastAPI |
| `GET` | `/api/players/{account_id}/summary` | Returns up to 20 matches' total count and win rate, seven-day match count and win rate, and the best eligible hero for the week. | OpenDota API |
| `GET` | `/api/players/{account_id}/heroes` | Returns matches played, wins, losses, and win rate for each hero stored for the account. | PostgreSQL |

Interactive API documentation is available at `/docs` while the local server is running.

> **Current data-source note:** The summary endpoint retrieves data from OpenDota, while the hero-performance endpoint queries PostgreSQL. Their totals can differ because they may cover different data windows or stored match histories.

### React dashboard

The `frontend/` directory contains a React and TypeScript dashboard with:

- Dota 2 account ID search.
- Total matches and win-rate cards.
- Seven-day match count and win-rate cards.
- Best Hero of the Week card.
- Loading and request-error states.

The current frontend consumes the player summary endpoint. A dedicated hero analytics page, performance charts, and match-history page are planned but are not yet part of the dashboard.

## Technology stack

- **Python** — API ingestion, ETL, and data processing.
- **OpenDota API** — Dota 2 match and hero data source.
- **PostgreSQL** — relational storage for player match history.
- **SQL** — player, daily, and weekly performance analysis.
- **Psycopg 3** — PostgreSQL connectivity.
- **FastAPI** — REST API.
- **React + TypeScript** — web dashboard.
- **Vite** — frontend development server and build tooling.

## Project structure

```text
.
├── frontend/                  # React + TypeScript dashboard
├── sql/
│   ├── player_performance.sql
│   ├── daily_performance.sql
│   └── weekly_performance.sql
├── src/
│   ├── analytics.py           # Python match and hero analytics
│   ├── api.py                 # OpenDota player-history requests
│   ├── database.py            # PostgreSQL connection
│   ├── display.py             # Console report formatting
│   ├── extract.py             # Individual match extraction example
│   ├── heroes.py              # Hero names and images
│   ├── load.py                # PostgreSQL match loader
│   ├── main.py                # ETL and console-report entry point
│   └── server.py              # FastAPI application and routes
├── requirements.txt
└── README.md
```

## Prerequisites

- Python 3
- PostgreSQL
- Node.js `20.19+` on the 20.x line or `22.12+`
- npm

## Setup

### 1. Clone the repository

```bash
git clone https://github.com/Jbpm3/dota2-match-analytics-etl-pipeline.git
cd dota2-match-analytics-etl-pipeline
```

### 2. Set up the Python environment

**Windows PowerShell**

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install --upgrade pip
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m pip install fastapi uvicorn
```

**macOS / Linux**

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install --upgrade pip
python -m pip install -r requirements.txt
python -m pip install fastapi uvicorn
```

`requirements.txt` includes `requests` and `psycopg[binary]`. FastAPI and Uvicorn are currently installed separately for the API server.

### 3. Create the PostgreSQL database and table

Create a database named `dota_analytics`, then connect to it and run:

```sql
CREATE TABLE IF NOT EXISTS player_matches (
    account_id BIGINT NOT NULL,
    match_id BIGINT NOT NULL,
    hero_id INTEGER NOT NULL,
    player_slot INTEGER NOT NULL,
    radiant_win BOOLEAN NOT NULL,
    start_time BIGINT NOT NULL,
    duration INTEGER,
    PRIMARY KEY (account_id, match_id)
);
```

The application connects to PostgreSQL on `localhost:5432` by default. Configure the connection credentials with environment variables before running the ETL script or API.

**Windows PowerShell**

```powershell
$env:DB_HOST = "localhost"
$env:DB_USER = "postgres"
$env:DB_PASSWORD = "your_postgres_password"
```

**macOS / Linux**

```bash
export DB_HOST="localhost"
export DB_USER="postgres"
export DB_PASSWORD="your_postgres_password"
```

Do not commit database passwords or other secrets to the repository. The current connection code reads `DB_PASSWORD` from the environment and defaults `DB_HOST` to `localhost` and `DB_USER` to `postgres`.

## Run the ETL pipeline and console report

The current `src/main.py` entry point uses account ID `909467283`. Change the `acc_id` value in that file to the account you want to process before running it.

**Windows PowerShell**

```powershell
.\.venv\Scripts\python.exe src/main.py
```

**macOS / Linux**

```bash
python src/main.py
```

The script retrieves match history, exercises pagination, loads the 90-day result set into PostgreSQL, and prints player and hero performance summaries. The loader reports how many new rows were inserted; running it again should not duplicate existing `(account_id, match_id)` records.

## Run the FastAPI server

From the repository root, with the database environment variables configured:

**Windows PowerShell**

```powershell
.\.venv\Scripts\python.exe -m uvicorn server:app --app-dir src --host 127.0.0.1 --port 8000 --reload
```

**macOS / Linux**

```bash
python -m uvicorn server:app --app-dir src --host 127.0.0.1 --port 8000 --reload
```

Open these URLs:

- API health check: <http://127.0.0.1:8000/health>
- Interactive API documentation: <http://127.0.0.1:8000/docs>

Example hero analytics request:

```text
GET http://127.0.0.1:8000/api/players/909467283/heroes
```

The hero endpoint returns statistics for the selected account using the match records already loaded into PostgreSQL. Run the ETL pipeline first if the database does not yet contain that player's matches.

## Run the React dashboard

Keep the FastAPI server running. Open a second terminal:

```bash
cd frontend
npm ci
npm run dev
```

Open the local URL printed by Vite. The dashboard starts with account ID `909467283`; enter another numeric Dota 2 account ID and select **Search Player** to request that player's summary. The current dashboard uses the summary endpoint.

## Current limitations and planned work

The project is under active development. The current implementation does not yet include:

- Daily and weekly performance API endpoints.
- A match-history API endpoint and match-history frontend page.
- A dedicated hero analytics frontend page.
- Performance-trend charts and date-range filters.
- An API-triggered data synchronization workflow.
- Automated tests and production deployment.
- A unified PostgreSQL-backed source for every dashboard metric.

The stored schema currently contains a selected set of match-level fields. More detailed statistics, such as kills, deaths, assists, GPM, and XPM, can be added in a future schema and ingestion update before building deeper gameplay analysis.

OpenDota data availability depends on the source API and match parsing. Not every match or field should be assumed to contain complete data.

## Roadmap

1. Complete the daily, weekly, and match-history API endpoints.
2. Separate database query functions from FastAPI route handlers.
3. Expand the frontend with hero analytics, trends, and match history.
4. Add data-quality checks, automated tests, and a repeatable synchronization workflow.
5. Deploy the frontend, API, and PostgreSQL database.
