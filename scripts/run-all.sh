#!/usr/bin/env bash
# Run the LucidGo backend, the frontend and the LucidTree API together in the
# current terminal, with each line of output prefixed by its server's name.
# Works in any terminal. Ctrl-C stops all three; if one exits, the others stop too.
#
# The LucidTree checkout defaults to a sibling of this repo; override with
#   LUCIDTREE_DIR=/path/to/LucidTree
#
# Written for the bash 3.2 that ships with macOS (no `wait -n`).
set -uo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
LUCIDTREE_DIR="${LUCIDTREE_DIR:-$(cd "$ROOT/.." && pwd)/LucidTree}"

if [[ ! -d "$LUCIDTREE_DIR" ]]; then
    echo "run-all: LucidTree not found at $LUCIDTREE_DIR (set LUCIDTREE_DIR=...)." >&2
    exit 1
fi

export PYTHONUNBUFFERED=1
pids=()

# prefix NAME COLOR: copy stdin to stdout with a colored "[NAME]" on each line.
prefix() {
    local label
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


stopping=0
cleanup() {
    [[ $stopping -eq 1 ]] && return
    stopping=1
    set +m  # no "[1] Interrupt ..." job notices
    echo
    echo "run-all: stopping servers..."
    local pid
    # Each server runs in its own process group (set -m below), so signalling the
    # group reaches every descendant: runserver's autoreloader, vite, uv's child...
    for pid in "${pids[@]}"; do
        kill -INT -- "-$pid" 2>/dev/null
    done
    sleep 2
    for pid in "${pids[@]}"; do
        kill -TERM -- "-$pid" 2>/dev/null
    done
    wait 2>/dev/null
}
trap 'cleanup; exit 130' INT TERM
trap cleanup EXIT

# Job control: give each background server its own process group, and keep
# SIGINT un-ignored in it (a non-interactive shell would otherwise ignore it).
set -m

start backend   32 "$ROOT/backend"  env -u VIRTUAL_ENV -u VIRTUAL_ENV_PROMPT uv run python manage.py runserver
start frontend  36 "$ROOT/frontend" npm run dev
start lucidtree 35 "$LUCIDTREE_DIR" env -u VIRTUAL_ENV -u VIRTUAL_ENV_PROMPT make runserver

echo "run-all: backend http://localhost:8000, frontend http://localhost:5173, LucidTree http://localhost:9000 (Ctrl-C to stop)"

# Stop everything as soon as any one server exits.
while :; do
    for pid in "${pids[@]}"; do
        if ! kill -0 "$pid" 2>/dev/null; then
            echo "run-all: a server exited; stopping the rest." >&2
            exit 1
        fi
    done
    sleep 1
done
