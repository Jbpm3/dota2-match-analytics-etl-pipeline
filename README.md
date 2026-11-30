# Dota 2 match analytics ETL pipeline

Python scripts that fetch Dota 2 match data from OpenDota and print match summaries, player history, and hero performance.

The current workflow fetches data, calculates match statistics, and prints the results. Data storage and loading are planned.

## Recent updates

- Player history now includes a rolling seven-day summary with a match count, win rate, and per-hero results.
- `src/main.py` is the player history entry point. It requests up to 100 matches and calls separate modules for API requests, analytics, and console output.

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

Set `acc_id` inside `main()` in [`src/main.py`](src/main.py) to the OpenDota account ID you want to inspect. The current example is `909467283`.

```powershell
.\.venv\Scripts\python.exe src/main.py
```

The script prints the number of returned matches and lists each match ID, hero name, and win or loss from the player's perspective. It displays `Unknown Hero` when an ID has no name in the OpenDota lookup.

The report shows the overall win rate and each hero's match count, wins, and win rate across the returned matches. It repeats those statistics for matches that started in the last seven days, measured from the time you run the script. The weekly summary uses the same returned matches, so it can omit older matches within the week if you played more than the request limit. If no matches qualify, the weekly win rate is shown as `0.00%` and the weekly hero summary has no rows.

To change the request limit, edit `fetch_match_history(acc_id, limit=100)` in `main()`.

## Project files

| File | Purpose |
| --- | --- |
| [`src/extract.py`](src/extract.py) | Fetches one match and prints its duration and team statistics. |
| [`src/main.py`](src/main.py) | Runs the player history and weekly reports. |
| [`src/api.py`](src/api.py) | Requests player match history from OpenDota. |
| [`src/analytics.py`](src/analytics.py) | Determines match results, calculates win rates and per-hero statistics, and filters matches by start time. |
| [`src/display.py`](src/display.py) | Prints match history and per-hero statistics. |
| [`src/heroes.py`](src/heroes.py) | Maps OpenDota hero IDs to localized names. |
| [`requirements.txt`](requirements.txt) | Lists the Python dependency. |

## Current limitations

- Results are printed to the console. The scripts do not save data to files or a database.
- API requests use a 15-second timeout and raise errors for unsuccessful HTTP responses. There is no retry logic.
