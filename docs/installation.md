# Installation

LucidGo runs on your own computer. There is no hosted version: the AI engine, [LucidTree](https://github.com/YianXie/LucidTree), needs real computing power, so it runs on your machine instead of a shared server. Setup takes three commands.

## Prerequisites

| Tool                             | Version | Notes                                                                |
| -------------------------------- | ------- | -------------------------------------------------------------------- |
| [git](https://git-scm.com/)      | any     |                                                                      |
| [uv](https://docs.astral.sh/uv/) | latest  | Python package manager; installs the Python versions both repos need |
| [Node.js](https://nodejs.org)    | 22.12+  | Includes npm. On macOS: `brew install node`                          |

Install uv with:

```bash
curl -LsSf https://astral.sh/uv/install.sh | sh
```

## Quickstart

```bash
git clone https://github.com/YianXie/LucidGo && cd LucidGo
make setup
make run-all
```

`make setup` (safe to re-run):

1. Clones LucidTree into `../LucidTree`, next to LucidGo, unless it is already there.
2. Installs the backend (uv), frontend (npm) and LucidTree (uv) dependencies.
3. Creates the local SQLite database, `backend/db.sqlite3`.
4. Downloads LucidTree's v1, v2, v3 and v3-9x9 model checkpoints (about 20 MB each) from [Hugging Face](https://huggingface.co/YianXie/LucidTree) into `../LucidTree/models/`.

**Optional: KataGo.** To compare LucidTree with [KataGo](https://github.com/lightvector/KataGo), install KataGo (on macOS: `brew install katago`) and restart `make run-all`. It then appears as "KataGo" in the Engine picker of the analysis settings. On other systems, or to use a different network, see [LucidTree's KataGo notes](https://github.com/YianXie/LucidTree#katago).

`make run-all` starts all three servers in your terminal, with each line labeled by server, and opens the app once they are up. Ctrl-C stops them all.

| Server    | URL                     |
| --------- | ----------------------- |
| Frontend  | `http://localhost:5173` |
| Backend   | `http://localhost:8000` |
| LucidTree | `http://localhost:9000` |

There is no login. Saved games and settings are stored only in your local database (`backend/db.sqlite3`).

Options for `make setup` and `make run-all`:

- `LUCIDTREE_DIR=/path/to/LucidTree` uses a LucidTree checkout somewhere other than `../LucidTree`.
- `RUN_ALL_BROWSER="Firefox"` opens another browser app; `RUN_ALL_BROWSER=none` opens nothing.

## Updating

```bash
git pull && (cd ../LucidTree && git pull)
make setup
```

`make run-all` also applies any new database migrations when it starts.

## Optional settings

Nothing needs configuring. To change a default, copy `backend/.env.example` to `backend/.env` (or `frontend/.env.example` to `frontend/.env`) and set:

| Variable        | File            | Default                 | Description                                      |
| --------------- | --------------- | ----------------------- | ------------------------------------------------ |
| `API_ENDPOINT`  | `backend/.env`  | `http://localhost:9000` | Where LucidTree runs                             |
| `API_TIMEOUT`   | `backend/.env`  | `120`                   | Seconds to wait for an analysis                  |
| `ALLOWED_HOSTS` | `backend/.env`  | empty                   | Extra host names to serve, comma-separated       |
| `ENVIRONMENT`   | `backend/.env`  | `development`           | `production` requires `SECRET_KEY` and HTTPS     |
| `SECRET_KEY`    | `backend/.env`  | insecure dev key        | Required only when `ENVIRONMENT=production`      |
| `VITE_API_URL`  | `frontend/.env` | `http://localhost:8000` | Where the backend runs, without a trailing slash |

LucidTree has its own optional settings, such as the maximum number of MCTS simulations; see its [README](https://github.com/YianXie/LucidTree#environment-variables).

## Starting the servers by hand

`make run-all` is the same as running these in three terminals:

```bash
cd backend && uv run python manage.py runserver   # http://localhost:8000
cd frontend && npm run dev                         # http://localhost:5173
cd ../LucidTree && make runserver                  # http://localhost:9000
```

## Troubleshooting

**`make run-all` says it is not set up yet:**
Run `make setup` first.

**`uv` not found:**
Install it from [docs.astral.sh/uv](https://docs.astral.sh/uv/getting-started/installation/), then open a new terminal.

**`npm install` fails:**
Clear the cache and retry: `npm cache clean --force`, then delete `frontend/node_modules` and run `make setup` again.

**The model download fails:**
Check that you can reach huggingface.co, then run `make models` in `../LucidTree` (or `make setup` again).

**Port already in use:**
Stop whatever is using port 5173, 8000 or 9000 (`lsof -i :8000` shows it), or start that server by hand on another port and point `API_ENDPOINT` / `VITE_API_URL` at it.

**Analysis requests return 502:**
The backend cannot reach LucidTree. Check that LucidTree is running on port 9000 (`curl http://localhost:9000/api/health/`).

**Analysis is slow:**
Lower "Num Simulations" in the analysis settings. LucidTree runs on your CPU, so large searches take a while.
