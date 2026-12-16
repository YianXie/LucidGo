#!/usr/bin/env bash
# One-time setup for running LucidGo locally: installs the backend, frontend and
# LucidTree (cloned next to this repo if it is not there yet), creates the
# SQLite database and downloads LucidTree's model checkpoints (~60 MB).
# Safe to re-run. Afterwards, `make run-all` starts everything.
#
# Override the LucidTree location with LUCIDTREE_DIR=/path/to/LucidTree.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
LUCIDTREE_DIR="${LUCIDTREE_DIR:-$(cd "$ROOT/.." && pwd)/LucidTree}"
LUCIDTREE_REPO="https://github.com/YianXie/LucidTree"

step() { printf '\n\033[1m==> %s\033[0m\n' "$1"; }
fail() { printf 'setup: %s\n' "$1" >&2; exit 1; }

step "Checking tools"
command -v git >/dev/null || fail "git is not installed."
command -v uv >/dev/null || fail "uv is not installed. Install it with:
    curl -LsSf https://astral.sh/uv/install.sh | sh"
command -v npm >/dev/null || fail "Node.js (22.12 or newer) is not installed: https://nodejs.org (or \`brew install node\`)."
node_major=$(node -p 'process.versions.node.split(".")[0]')
[[ $node_major -ge 22 ]] || fail "Node.js 22.12 or newer is needed; found $(node -v)."
echo "git, uv $(uv --version | cut -d' ' -f2), node $(node -v): ok"

if [[ ! -d "$LUCIDTREE_DIR" ]]; then
    step "Cloning LucidTree into $LUCIDTREE_DIR"
    git clone "$LUCIDTREE_REPO" "$LUCIDTREE_DIR"
elif [[ -d "$LUCIDTREE_DIR/.git" ]]; then
    # Keep an existing checkout current, so LucidGo's features (e.g. KataGo)
    # have the LucidTree they need. Only a clean main is updated; anything
    # else is someone's work in progress, so it is left alone.
    step "Updating LucidTree in $LUCIDTREE_DIR"
    branch=$(git -C "$LUCIDTREE_DIR" rev-parse --abbrev-ref HEAD)
    if [[ $branch == main && -z $(git -C "$LUCIDTREE_DIR" status --porcelain --untracked-files=no) ]]; then
        git -C "$LUCIDTREE_DIR" pull --ff-only ||
            echo "Could not update LucidTree; continuing with the current checkout." >&2
    else
        echo "LucidTree is on '$branch' or has local changes: not updating it (run \`git pull\` there yourself)." >&2
    fi
fi

step "Backend: installing dependencies and creating the database"
(cd "$ROOT/backend" && env -u VIRTUAL_ENV uv sync --dev && env -u VIRTUAL_ENV uv run python manage.py migrate --no-input)

step "Frontend: installing dependencies"
(cd "$ROOT/frontend" && npm install)

step "LucidTree: installing dependencies and downloading models"
(cd "$LUCIDTREE_DIR" && env -u VIRTUAL_ENV make setup)

step "Done"
echo "Start everything with:  make run-all"
echo "Then open http://localhost:5173 (run-all opens it for you)."
