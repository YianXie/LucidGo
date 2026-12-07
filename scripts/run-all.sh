#!/usr/bin/env bash
# Launch the LucidGo backend, the frontend and the LucidTree API, each in its own
# terminal window (macOS only).
#
# Uses iTerm2 when it is installed, otherwise Terminal.app. Override with
#   RUN_ALL_TERMINAL=iterm|terminal
# The LucidTree checkout defaults to a sibling of this repo; override with
#   LUCIDTREE_DIR=/path/to/LucidTree
set -euo pipefail

if [[ "$(uname -s)" != "Darwin" ]]; then
    echo "run-all: this target needs macOS (it opens terminal windows via osascript)." >&2
    exit 1
fi

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
LUCIDTREE_DIR="${LUCIDTREE_DIR:-$(cd "$ROOT/.." && pwd)/LucidTree}"

if [[ ! -d "$LUCIDTREE_DIR" ]]; then
    echo "run-all: LucidTree not found at $LUCIDTREE_DIR (set LUCIDTREE_DIR=...)." >&2
    exit 1
fi

q() { printf '%q' "$1"; }

commands=(
    "unset VIRTUAL_ENV VIRTUAL_ENV_PROMPT && cd $(q "$ROOT/backend") && uv run python manage.py runserver"
    "cd $(q "$ROOT/frontend") && npm run dev"
    "unset VIRTUAL_ENV VIRTUAL_ENV_PROMPT && cd $(q "$LUCIDTREE_DIR") && make runserver"
)

terminal="${RUN_ALL_TERMINAL:-}"
if [[ -z "$terminal" ]]; then
    if open -Ra iTerm >/dev/null 2>&1; then
        terminal=iterm
    else
        terminal=terminal
    fi
fi

# The commands are passed to AppleScript as arguments (argv), never spliced into
# the script text, so paths with quotes or spaces cannot break the script.
case "$terminal" in
    iterm)
        osascript - "${commands[@]}" <<'APPLESCRIPT'
on run argv
    tell application "iTerm"
        activate
        repeat with cmd in argv
            set newWindow to (create window with default profile)
            tell current session of newWindow to write text (cmd as text)
        end repeat
    end tell
end run
APPLESCRIPT
        ;;
    terminal)
        osascript - "${commands[@]}" <<'APPLESCRIPT'
on run argv
    tell application "Terminal"
        activate
        repeat with cmd in argv
            do script (cmd as text)
        end repeat
    end tell
end run
APPLESCRIPT
        ;;
    *)
        echo "run-all: unknown RUN_ALL_TERMINAL '$terminal' (use iterm or terminal)." >&2
        exit 1
        ;;
esac
