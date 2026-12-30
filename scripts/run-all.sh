#!/usr/bin/env bash
# Run the LucidGo backend, the frontend and the LucidTree API together in the
# current terminal, with each line of output prefixed by its server's name.
# Works in any terminal. Ctrl-C stops all three; if one exits, the others stop too.
# Once all three answer HTTP, the frontend opens in Google Chrome (or the default
# browser if Chrome isn't installed).
#
# The LucidTree checkout defaults to a sibling of this repo; override with
#   LUCIDTREE_DIR=/path/to/LucidTree
# Pick another browser app, or turn the auto-open off, with
#   RUN_ALL_BROWSER="Firefox"   /   RUN_ALL_BROWSER=none
#
# Written for the bash 3.2 that ships with macOS (no `wait -n`).
set -uo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
LUCIDTREE_DIR="${LUCIDTREE_DIR:-$(cd "$ROOT/.." && pwd)/LucidTree}"

if [[ ! -d "$LUCIDTREE_DIR" ]]; then
    echo "run-all: LucidTree not found at $LUCIDTREE_DIR. Run \`make setup\` first" >&2
    echo "         (or set LUCIDTREE_DIR=... to an existing checkout)." >&2
    exit 1
fi
if [[ ! -f "$ROOT/backend/db.sqlite3" || ! -d "$ROOT/frontend/node_modules" ]] ||
    ! ls "$LUCIDTREE_DIR"/models/*.pt >/dev/null 2>&1; then
    echo "run-all: not set up yet (no database, node_modules or LucidTree model). Run \`make setup\` first." >&2
    exit 1
fi
# LucidGo expects LucidTree features that an old checkout lacks. Check for the
# newest one: a LucidTree without board_size ignores it and answers for 19x19.
if ! grep -qs board_size "$LUCIDTREE_DIR/src/api/game_api/serializers.py"; then
    echo "run-all: warning: LucidTree at $LUCIDTREE_DIR is out of date: 9x9 games will get wrong analysis." >&2
    echo "         Run \`make setup\` (it updates LucidTree) or \`git pull\` there." >&2
fi

BACKEND_URL="http://localhost:8000"
FRONTEND_URL="http://localhost:5173"
LUCIDTREE_URL="http://localhost:9000"
BROWSER_APP="${RUN_ALL_BROWSER-Google Chrome}"
READY_TIMEOUT="${RUN_ALL_READY_TIMEOUT:-180}"

export PYTHONUNBUFFERED=1
pids=()

# prefix NAME COLOR: copy stdin to stdout with a colored "[NAME]" on each line.
prefix() {
    local label
    # Ignore Ctrl-C: keep relaying until the server closes its output, so its
    # shutdown messages still show up.
    trap '' INT
    if [[ -t 1 ]]; then
        label=$(printf '\033[%sm%-9s\033[0m' "$2" "[$1]")
    else
        label=$(printf '%-9s' "[$1]")
    fi
    while IFS= read -r line || [[ -n "$line" ]]; do
        printf '%s %s\n' "$label" "$line"
    done
}

# start NAME COLOR DIR COMMAND...: run COMMAND in DIR in the background.
start() {
    local name=$1 color=$2 dir=$3
    shift 3
    (cd "$dir" && exec "$@") </dev/null > >(prefix "$name" "$color") 2>&1 &
    pids+=("$!")
}


# alive: succeed if any server's process group still has a process in it.
alive() {
    local pid
    for pid in "${pids[@]}"; do
        kill -0 -- "-$pid" 2>/dev/null && return 0
    done
    return 1
}

# signal_all SIG SECONDS: send SIG to every server's process group, then wait up
# to SECONDS for all of them to exit. Fails if any are still running.
signal_all() {
    local sig=$1 tries=$(($2 * 10)) pid
    for pid in "${pids[@]}"; do
        kill "-$sig" -- "-$pid" 2>/dev/null
    done
    while ((tries-- > 0)); do
        alive || return 0
        sleep 0.1
    done
    ! alive
}

stopping=0
cleanup() {
    [[ $stopping -eq 1 ]] && return
    stopping=1
    trap '' INT  # a second Ctrl-C must not cut the shutdown short
    echo
    echo "run-all: stopping servers..."
    # Each server runs in its own process group (set -m below), so signalling the
    # group reaches every descendant: runserver's autoreloader, vite, uv's child...
    # Ask nicely, then insist, so nothing is left holding a port.
    signal_all INT 5 || signal_all TERM 3 || {
        echo "run-all: servers did not stop; killing them." >&2
        signal_all KILL 2
    }
    wait 2>/dev/null
    echo "run-all: all servers stopped."
}
trap 'cleanup; exit 130' INT TERM
trap cleanup EXIT

# Job control, only while starting the servers: it gives each one its own process
# group and keeps SIGINT un-ignored in it (a non-interactive shell would otherwise
# ignore it). It must be off again before the loop below: with it on, every
# foreground command (the loop's `sleep`, `curl`) runs in a process group of its
# own that the terminal hands Ctrl-C to, so the script never sees it. macOS's
# bash 3.2 then just runs the next iteration, and Ctrl-C appears to do nothing.
set -m
# The backend applies any new migrations (e.g. after a `git pull`) before starting.
start backend   32 "$ROOT/backend"  env -u VIRTUAL_ENV -u VIRTUAL_ENV_PROMPT sh -c 'uv run python manage.py migrate --no-input && exec uv run python manage.py runserver'
start frontend  36 "$ROOT/frontend" npm run dev
start lucidtree 35 "$LUCIDTREE_DIR" env -u VIRTUAL_ENV -u VIRTUAL_ENV_PROMPT make runserver
set +m

echo "run-all: backend $BACKEND_URL, frontend $FRONTEND_URL, LucidTree $LUCIDTREE_URL (Ctrl-C to stop)"

# up URL: succeed once something answers HTTP at URL (any status, even a 404).
up() {
    curl -s -o /dev/null --max-time 2 "$1"
}

# open_frontend: open the frontend in $BROWSER_APP, else the default browser.
open_frontend() {
    case "$BROWSER_APP" in
        "" | none | 0 | false | off) return ;;
    esac
    echo "run-all: all servers are up; opening $FRONTEND_URL"
    if command -v open >/dev/null 2>&1; then  # macOS
        open -a "$BROWSER_APP" "$FRONTEND_URL" 2>/dev/null || open "$FRONTEND_URL"
    elif command -v xdg-open >/dev/null 2>&1; then
        xdg-open "$FRONTEND_URL" >/dev/null 2>&1 &
    else
        echo "run-all: no way to open a browser here; visit $FRONTEND_URL" >&2
    fi
}

# Stop everything as soon as any one server exits; open the browser once all
# three are answering.
opened=0
started=$SECONDS
while :; do
    for pid in "${pids[@]}"; do
        if ! kill -0 "$pid" 2>/dev/null; then
            echo "run-all: a server exited; stopping the rest." >&2
            exit 1
        fi
    done
    if [[ $opened -eq 0 ]]; then
        if up "$BACKEND_URL/api/health/" && up "$FRONTEND_URL/" && up "$LUCIDTREE_URL/"; then
            opened=1
            open_frontend
        elif ((SECONDS - started > READY_TIMEOUT)); then
            opened=1
            echo "run-all: servers not all up after ${READY_TIMEOUT}s; not opening a browser." >&2
        fi
    fi
    sleep 1
done
