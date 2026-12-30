# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

LucidGo is a Go game analysis web app. There is no hosted deployment: users run LucidGo and LucidTree locally (`make setup`, then `make run-all`), so defaults target localhost and there is no rate limiting. Users upload SGF files, navigate moves on an interactive board, and request AI-powered position analysis (win rates, top moves, policy heatmaps) backed by a LucidTree API.

## Common Commands

All top-level `make` targets coordinate both backend and frontend:

```bash
make setup       # One-time local setup (scripts/setup.sh): clone ../LucidTree if missing, install all three, migrate, download LucidTree checkpoints
make install     # uv sync --dev (backend) + npm install (frontend)
make test        # Django test suite + Jest
make lint        # ruff check + eslint
make format      # ruff format + isort + prettier
make security    # pip-audit + bandit + npm audit
make ci-local    # Full CI pipeline locally
make clean       # Remove caches and build artifacts
make run-all     # Run backend + frontend + LucidTree in the current terminal, prefixed output (Ctrl-C stops all); migrates the backend first, refuses to start before `make setup`, and opens the frontend in Chrome once all are up (`RUN_ALL_BROWSER=none` to skip)
```

### Backend (Django)

```bash
cd backend
uv sync --dev                        # Install dependencies
source .venv/bin/activate            # Activate venv
python manage.py migrate             # Apply migrations
python manage.py runserver           # Dev server at http://localhost:8000

uv run python manage.py test                        # Run all tests
uv run python manage.py test preferences            # Run tests for a specific app
uv run python manage.py test api.tests.HealthTest   # Run a single test class
uv run ruff check .                                 # Lint
uv run ruff format .                                # Format
```

### Frontend (React + Vite)

```bash
cd frontend
npm install
npm run dev          # Dev server at http://localhost:5173
npm run build        # Type-check + production build
npm run lint         # ESLint
npm run typecheck    # tsc --noEmit
npm run test         # Jest (src/**/*.test.ts; jest.transform.cjs compiles them with the project's own typescript)
```

### Landing page (`site/`)

Static page for lucidgo.org (plain HTML/CSS/JS, no build step, separate from `frontend/`). Preview with `python3 -m http.server -d site 8080`; `.github/workflows/pages.yml` deploys it to GitHub Pages on pushes to `main` that touch `site/`. The hero's numbers (`STEPS` in `site/main.js`) are recorded LucidTree output, not made up: re-record them rather than editing by hand.

## Architecture

### Stack

- **Backend**: Python 3.12, Django 5.2, Django REST Framework, `sgfmill` (SGF parsing). No authentication: LucidGo is single-user and local, so every endpoint is open and there are no accounts.
- **Frontend**: React 18, TypeScript, Vite 7, MUI v7, Tailwind v4, `@sabaki/go-board`
- **Package managers**: `uv` (backend), `npm` (frontend)

### Request Flow

1. **Settings**: `SettingsContext.tsx` loads the single `UserSettings` record from `GET /api/settings/` before rendering the app.

2. **SGF Upload** → `POST /api/get-game-data/` → Django parses with `sgfmill` → returns `GameData` (moves, board size, komi, players, winner).

3. **Analysis** → `POST /api/analyze/` → Django proxies the request to the external LucidTree API via `httpx` → returns top moves with win rates, visit counts, policy values.

### Backend Apps

Two Django apps under `backend/`:

- **`api/`** — Game/session persistence and LucidTree proxying. `AnalyzeView` and `WinrateView` forward requests to LucidTree via a module-level `httpx.Client` singleton (see `get_http_client()` / `close_http_client()`) in `forward_to_lucidtree()`, which passes LucidTree's 400/429 replies (and `Retry-After`) through and maps everything else non-2xx to 502/504. Nothing is rate-limited now, but the frontend still retries 429s (`postWithRateLimitRetry` in `api.ts`). `AnalysisSessionCreateView` deduplicates: if the latest session for a game has the same `analysis_config`, it overwrites results in-place rather than inserting a new row.
- **`preferences/`** — The single `UserSettings` record (`UserSettings.load()`), served at `/api/settings/`. The app was called `auth`; its label is still `lucidgo_auth` so existing tables and migrations carry over. Migration `0005` kept the settings of the last user to log in when accounts were removed (`api` `0007` dropped `Game.user`, so all saved games are shared).

### Key API Endpoints

| Method           | Path                                 | Purpose                                                        |
| ---------------- | ------------------------------------ | -------------------------------------------------------------- |
| GET/PUT          | `/api/settings/`                     | The `UserSettings` record (analysis config + general settings) |
| GET              | `/api/health/`                       | Health check                                                   |
| POST             | `/api/get-game-data/`                | Parse SGF file                                                 |
| GET              | `/api/models/`                       | Proxy LucidTree's model list (settings picker)                 |
| POST             | `/api/analyze/`                      | Proxy analysis to LucidTree                                    |
| POST             | `/api/winrate/`                      | Proxy winrate computation to LucidTree                         |
| GET/POST         | `/api/games/`                        | List / create `Game` objects                                   |
| GET/PATCH/DELETE | `/api/games/<uuid>/`                 | Retrieve, rename (`{"name": ...}`) or delete a `Game`          |
| POST             | `/api/games/<uuid>/analyses/`        | Create or overwrite an `AnalysisSession`                       |
| GET/DELETE       | `/api/games/<uuid>/analyses/<uuid>/` | Retrieve or delete an `AnalysisSession`                        |

### Frontend Routes

- `/demo/` — Redirects to `/analyze/` (the old sandbox page was removed)
- `/analyze/` — Full game management: upload, navigate, analyze, select boards for comparison; loads game via `?gameID=<uuid>` query param
- `/self-play/` — AI vs AI viewer: each side picks its own algorithm and model; `useSelfPlay` requests one move at a time (`buildSelfPlayMoveRequest`, shared rules/komi), with start/pause/step, a delay between moves and a move limit (LucidTree rarely passes). When paused or finished the game can be saved (source `live`), downloaded as SGF or opened in Analyze
- `/compare?gameIDs=id1,id2,...` — Side-by-side multi-lane overlay board for 2–5 games
- `/settings/` and `/settings/:id/` — One page: general settings and the default analysis config (`:id` = `general-settings` / `analysis-config` scrolls to that section). One Save for both; unsaved changes show a bar and a `beforeunload` warning (BrowserRouter has no `useBlocker`, so in-app navigation is not blocked)
- `/games/` — Saved games list (`SavedGames.tsx`): search, sort, rename, download SGF, delete; a checkbox on each card selects it for bulk Compare (2–5), Download SGF or Delete (acting only on selected games the search still shows); `/profile/` redirects here
- `/docs/:id/` — MDX-rendered documentation

### State Architecture

- **`SettingsContext.tsx`** — `useSettings()` gives `userSettings` / `setUserSettings`. It fetches `/api/settings/` once and renders nothing until that finishes (defaults on failure), so pages never mount with stale defaults.
- **`GameState`** (owned by `Analyze.tsx` and each lane in `Compare.tsx`) — holds `gameData`, `analysisData`, `analysisConfig`, and `draftAnalysisConfig`. The split config pattern: `analysisConfig` is the active config used for API calls; `draftAnalysisConfig` is the working copy in the settings sidebar. Changes only take effect when the user clicks Save.
- **`Game.tsx`** — Stateless card component; owns no state of its own. All board display, interaction callbacks, and settings UI are passed as props by the parent page. The parent provides an `updateGame` callback to mutate `GameState`.
- **`analysisData`** — Sparse `(AnalysisResult | null)[]` array indexed by move number (0 = game start, N = after move N). A `null` entry means that position has not been analyzed yet.
- **`UserSettings` model** — Persists `analysis_config` and `general_settings` (e.g. `auto_save_games`) JSON on the backend; there is one row.
- **`Game` model** — UUID PK; stores parsed SGF data plus raw `sgf_data`.
- **`AnalysisSession` model** — UUID PK linked to `Game`; stores `analysis_config` and per-move results JSON.

### Board Interaction

- **Keyboard.** `useMoveKeys` (Analyze, Compare, Self-play): ←/→ one move, Shift+←/→ five, Home/End. On Analyze it acts on the active board (the last one clicked or focused, outlined when there are several). It ignores keys typed in inputs, sliders, menus and dialogs.
- **Variations.** In review mode a click on the board tries a move there. The variation is local state in `GameBoard` (numbered stones, analysis overlays hidden), never part of `gameData`, and ends when the position changes, on Esc or "Back to the game". Right-click takes back a variation move, else steps back one move. `allowVariations={false}` turns it off.
- **Analyze buttons use the panel's settings.** `applyDraftConfig` (Analyze, Compare) saves the draft config before a run, so unsaved edits are never ignored. Live play also uses the draft.
- **Analyze All Moves.** `utils/analyzeAll.ts` runs the positions one by one with an `AbortController` (Cancel on the board's loading overlay), stops after 3 failures in a row, and reports once with a single toast. Unreached or failed positions keep their previous result. A session is saved only after a complete run.
- **Top moves.** `TopMovesTable` lists the current position's `top_moves` (win rate, score, visits, policy). Hovering, focusing or clicking a row sets `GameBoard`'s `previewTopMoveIndex`, which rings the move and draws its prediction graph, the same as hovering the move on the board.
- **Play with AI.** The user picks a colour (`GameState.userColor`); `GameBoard` handles AI replies, undo, resign and two passes. `onLiveGameEnd` turns the board into an ordinary review board (`live: false`, `source: "live"`, SGF from `utils/sgf.ts`), so it can be navigated, analyzed and saved.
- **Win-rate chart.** `WinRate` plots Black's win rate on a fixed 0–100 axis, shaded against the 50% line. With `series` (Compare) it draws one coloured line per lane instead.
- **Analysis buttons.** `AnalysisActionButtons` (Analyze, Compare, mobile drawer): "Analyze this position" (primary), "Analyze all moves", "Quick win rate" (`/winrate/`), plus Save/Discard settings when the draft is dirty. `AnalysisConfigFields` groups the settings into General (engine, algorithm, strength, rules, komi, max time), Output and Advanced (search tuning, temperature, seed).
- **Duplicate board.** `duplicateBoard` in `Analyze.tsx` opens the same game on a new board (for comparing configs).
- **Board drawing.** Single-overlay suggestions are teal circles with a rank badge (1 = best, solid with a white outline); the last move is a ring in the opposite stone colour. The canvas `aria-label` describes the move, last move and ranked suggestions.
- **Saved analyses.** Opening a saved game loads its latest `AnalysisSession` and says so in a toast; `SavedAnalysesMenu` (history button) lists all of them with `describeSessionConfig` (engine, algorithm, simulations/visits).
- **Comparison bar.** `ComparisonReadyIndicator` floats over the page and sets `--compare-bar-space` (Analyze adds it as bottom padding) and `--toastify-toast-bottom` while open.
- **Buttons and tabs** are sentence case (theme override of MUI's uppercase).
- **Confirmations.** Unsave and Delete board (when a game is loaded) go through `ConfirmDialog`.

### Compare Page Lane Model

`Compare.tsx` reads `?gameIDs=` from the URL and builds a `CompareLane[]` array. Each lane has its own `analysisConfig`, `analysisData`, `winrate`, and a color from `frontend/src/utils/compareColors.ts` (5-color high-contrast palette). `GameBoard` receives an `overlays[]` prop instead of a single `analysisData`; top-1 markers per lane are fan-offset on colliding positions and color-coded. A **Run for all lanes** toggle parallelizes actions across lanes via `Promise.all`. The lanes' win rates share one chart (`winrateSeries`), and a complete Analyze all moves run saves an `AnalysisSession` for that lane's game. Bad or missing game ids send the user back to Analyze / Saved games with a toast.

### Analysis Config

`AnalysisConfig` (defined in `frontend/src/types/game.ts`) has five sections: `general` (algorithm, rules, komi, `model`), `nn` (neural net params), `mcts` (simulations, c_puct, dirichlet), `minimax` (depth, use_alpha_beta), `output` (top_moves count, include_policy/winrate/visits). `frontend/src/utils/buildAnalysisRequest.ts` constructs the LucidTree request from this config and the current board state. `general.model` is a LucidTree checkpoint name sent as `params.model` on both `/analyze/` and `/winrate/`; `""` (the default) sends nothing so LucidTree picks its default, which keeps saved configs working if a checkpoint is renamed. The picker's options come from `GET /api/models/` (`useAvailableModels`). `general.temperature` is also sent as `params.move_temperature` on Play with AI and self-play move requests (`buildAIMoveRequest`, `buildSelfPlayMoveRequest`; not for minimax or KataGo), so LucidTree samples the move to play and `general.seed` makes the draw repeatable; analysis requests don't send it, so their top moves stay ranked.

**KataGo.** `general.model === "katago"` (`KATAGO_MODEL`, `isKataGo()`) selects LucidTree's external KataGo engine; the picker (labelled "Engine") lists it when `/api/models/` reports `katago.available`, and shows it disabled ("not installed") otherwise. With KataGo the algorithm options are KataGo Search (`mcts`) and KataGo Raw Network (`nn`); its search reads the optional `katago` section (`max_visits`, `wide_root_noise`; `katagoSettings()` fills defaults for configs saved before it existed) instead of `mcts`, and `output.include_ownership` (default true) asks for territory. `buildWinrateRequest` also sends komi/rules for KataGo. Results add `score_lead` (per top move and in stats, positive = Black) and `stats.ownership` (one value per point, -1 White to 1 Black, `row * size + col`, row 0 at the bottom, same as `[row, col]` in `GameBoard`). `GameBoard` shades ownership (`showTerritory`, toggled by `aiView.showTerritory` in the AI tools menu; single-overlay boards only) and labels top moves with the score lead from the side to move's view; `WinRate` shows the position's score lead.

### GTP Coordinate System

Go moves are stored internally as `[row, col]` pairs but the LucidTree API uses GTP notation (e.g., `"D4"`). Conversion utilities are in `frontend/src/utils/coordinates.ts`: `toGTPFormat`, `toRowColFormat`, `parseGtpBoardPoint`.

### Non-Obvious Constraints

- **Board sizes are 9×9 and 19×19** (`SUPPORTED_BOARD_SIZES`); other SGF sizes are refused at upload with a toast. The size is the game's own (`boardSizeOf(gameData)`, 19 as fallback), so pass it on instead of using `BOARD_SIZE`: to the request builders (`board_size`), `parseGtpBoardPoint` and `AnalysisConfigFields`. `boardGeometry` places the points on the canvas. Self-play is 19×19 only. An empty board's `GameState.newGameSize` (the Board size toggle) picks the sample (`SGF_SAMPLES`) and the Play with AI size; `shownBoardSize` is the size to use while there may be no game yet.
- **Each LucidTree network plays one size.** `/api/models/` reports `defaults` (model per board size) and `board_sizes` (what each model was trained on). Loading a game goes through `configForGame(config, gameData, models)` with `await fetchModels()`: the game's komi, and an engine for its size: the chosen model if it was trained on it, else LucidTree's default for the size (v3-9x9 on 9×9), else KataGo's search. `modelPlaysSize` also decides which models the engine picker disables. MiniMax is 19×19 only. Compare refuses games of different sizes.
- **`analysisData` index semantics.** Index `i` in `analysisData` represents the board state _after_ move `i` has been played (0 = empty board). Off-by-one errors here cause the wrong position to be sent to LucidTree.
- **`AnalysisConfig` is not auto-propagated.** When a user updates their default config in Settings, it applies to newly created boards only. Existing `GameState` entries in the current session keep their old config.

## Environment Variables

All optional; nothing is needed to run locally. The database is always SQLite (`backend/db.sqlite3`).

**Backend** (`backend/.env.example` → `.env`):

- `ENVIRONMENT` — `development` (default) | `production` (requires `SECRET_KEY`, turns on HTTPS-only cookies/redirects)
- `SECRET_KEY` — Django secret key (insecure fallback in development)
- `API_ENDPOINT` — LucidTree API base URL (default `http://localhost:9000`)
- `API_TIMEOUT` — HTTP timeout in seconds (default 120; LucidTree's own per-request budget is 100 s)
- `ALLOWED_HOSTS` — extra hosts, comma-separated (localhost/127.0.0.1 always allowed)

**Frontend** (`frontend/.env.example` → `.env` or `.env.local`):

- `VITE_API_URL` — Backend base URL, no trailing slash (default `http://localhost:8000`)
