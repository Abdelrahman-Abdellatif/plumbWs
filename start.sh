#!/usr/bin/env bash
# Starts PlumbWS on http://127.0.0.1:4173 — works fully offline.
set -e
cd "$(dirname "$0")"
export PATH="$HOME/.local/node/bin:$PATH"
if ! command -v node >/dev/null; then
  echo "Node.js was not found. Install it, or put it in ~/.local/node." >&2
  exit 1
fi
[ -d node_modules ] || npm install
# Rebuild when the source is newer than the last build
if [ ! -f dist/index.html ] || [ -n "$(find src public index.html -newer dist/index.html -print -quit)" ]; then
  echo "Building PlumbWS…"
  npm run build >/dev/null
fi
URL="http://127.0.0.1:4173"
( sleep 1.5; xdg-open "$URL" >/dev/null 2>&1 || true ) &
echo "PlumbWS is running at $URL  (press Ctrl+C to stop)"
exec npx vite preview --port 4173 --host 127.0.0.1 --strictPort
