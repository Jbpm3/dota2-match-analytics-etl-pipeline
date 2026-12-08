# Dota 2 match analytics ETL pipeline

Fetch Dota 2 match data from OpenDota and explore player performance in the console, through a FastAPI endpoint, or in the React dashboard.

## What's new

- The console report fetches seven days of match history in pages of 100. It also prints pagination diagnostics for a 90-day window.
- The weekly report ranks heroes with at least three matches by win rate, then by wins.
- The FastAPI summary endpoint returns match counts, win rates, and the top eligible hero. The React and TypeScript dashboard lets you look up a player by Dota 2 account ID and displays four cards for match counts and win rates.

## Setup

Install Python 3, then run these commands from the repository root. The scripts depend on `requests`, listed in `requirements.txt`.

### Windows PowerShell

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
```

### macOS and Linux

```bash
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
```

The commands below use the Windows virtual environment. On macOS and Linux, replace `.\.venv\Scripts\python.exe` with `.venv/bin/python`.

## View a match

Set `match_id` in [`src/extract.py`](src/extract.py) to the match you want to inspect. The current example is `9105978646`.

```powershell
.\.venv\Scripts\python.exe src/extract.py
```

The script prints:

- The match ID and duration in minutes and seconds.
- Separate Radiant and Dire rosters.
- Each player's name, hero ID, and kills/deaths/assists. Missing names appear as `Anonymous Player`.

## View player match history

Set `acc_id` in [`src/main.py`](src/main.py) to the OpenDota account ID you want to inspect. The example uses `909467283`. Use an account with at least 11 recorded matches because the pagination diagnostics read the first match from each of the first two pages.

```powershell
.\.venv\Scripts\python.exe src/main.py
```

The console lists up to 20 matches with localized hero names and win or loss results. It reports win rate and per-hero match counts, wins, and win rates for those matches and separately for the paginated seven-day history. It prints the top eligible hero for the week when one qualifies.

## Run the API and dashboard

From the repository root, install the server dependencies and start Uvicorn. Install `fastapi` and `uvicorn` separately from the packages in `requirements.txt`.

```powershell
.\.venv\Scripts\python.exe -m pip install fastapi uvicorn
.\.venv\Scripts\python.exe -m uvicorn server:app --app-dir src --host 127.0.0.1 --port 8000
```

Use [the interactive API docs](http://127.0.0.1:8000/docs) to try these routes.

| Route | Response |
| --- | --- |
| `GET /health` | Server status. |
| `GET /api/players/{account_id}/summary` | Match count and win rate for up to 20 matches, weekly match count and win rate, and `best_hero` or `null` if no hero qualifies. |

The API makes one OpenDota request for the seven-day window. The console fetches that window across multiple pages, so their weekly totals can differ.

In a second terminal at the repository root, use Node.js 20.19+ on the 20.x line or Node.js 22.12+ and start Vite.

```sh
cd frontend
npm ci
npm run dev
```

Open the local URL that Vite prints. Vite proxies `/api` requests to the server on port 8000. The dashboard opens with account `909467283`. To look up another player, enter their numeric Dota 2 account ID and select **Search Player**. The **Total Matches** and **Win Rate** cards cover up to 20 returned matches. The two weekly cards cover the seven-day history returned by the API. The dashboard displays an error message if the request fails.

## Project files

| File | Purpose |
| --- | --- |
| [`src/extract.py`](src/extract.py) | Fetches one match and prints its duration and team statistics. |
| [`src/main.py`](src/main.py) | Runs the console player report and pagination diagnostics. |
| [`src/api.py`](src/api.py) | Requests OpenDota player history with optional date filtering and pagination. |
| [`src/analytics.py`](src/analytics.py) | Calculates match results and win rates, and ranks eligible weekly heroes. |
| [`src/display.py`](src/display.py) | Prints the console reports. |
| [`src/heroes.py`](src/heroes.py) | Maps OpenDota hero IDs to localized names. |
| [`src/server.py`](src/server.py) | Exposes the health and player summary routes. |
| [`frontend/`](frontend/) | Contains the React and TypeScript dashboard and Vite configuration. |

## Current limitations

- Reports use live OpenDota responses. PostgreSQL storage and SQL analysis are planned.
- OpenDota requests use a 15-second timeout and raise errors for unsuccessful HTTP responses.
