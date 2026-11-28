#!/usr/bin/env bash
# Galaxy Wars — one-command launcher (macOS / Linux).
#   ./run.sh          dev mode: server + hot-reloading client  → http://localhost:5173
#   ./run.sh prod     build the client, serve everything on one port → http://localhost:8787
#   ./run.sh test     run the test suite
set -euo pipefail

cd "$(dirname "$0")"
MODE="${1:-dev}"
MIN_NODE_MAJOR=22
MIN_NODE_MINOR=13

bold() { printf '\033[1m%s\033[0m\n' "$*"; }
info() { printf '\033[36m▸\033[0m %s\n' "$*"; }
fail() { printf '\033[31m✗ %s\033[0m\n' "$*" >&2; exit 1; }

# ---- Node.js check -----------------------------------------------------------
node_ok() {
  command -v node >/dev/null 2>&1 || return 1
  local v major minor
  v="$(node -p 'process.versions.node')"
  major="${v%%.*}"; minor="$(echo "$v" | cut -d. -f2)"
  [ "$major" -gt "$MIN_NODE_MAJOR" ] || { [ "$major" -eq "$MIN_NODE_MAJOR" ] && [ "$minor" -ge "$MIN_NODE_MINOR" ]; }
}

if ! node_ok; then
  echo "Galaxy Wars needs Node.js ${MIN_NODE_MAJOR}.${MIN_NODE_MINOR}+ (found: $(node -v 2>/dev/null || echo none))."
  if command -v brew >/dev/null 2>&1; then
    read -r -p "Install the latest Node.js with Homebrew now? [Y/n] " ans
    if [[ "${ans:-Y}" =~ ^[Yy]$ ]]; then
      brew install node || brew upgrade node
      hash -r
      node_ok || fail "Node is still too old. Open a new terminal and run ./run.sh again."
    else
      fail "Install Node.js from https://nodejs.org and run ./run.sh again."
    fi
  else
    fail "Install Node.js from https://nodejs.org (LTS) and run ./run.sh again."
  fi
fi
info "Node $(node -v)"

# ---- dependencies --------------------------------------------------------------
if [ ! -d node_modules ] || [ package.json -nt node_modules/.package-lock.json ]; then
  info "Installing dependencies (first run takes a minute)…"
  npm install --no-audit --no-fund
fi

# ---- helpers -------------------------------------------------------------------
lan_ip() {
  ipconfig getifaddr en0 2>/dev/null || ipconfig getifaddr en1 2>/dev/null ||
    hostname -I 2>/dev/null | awk '{print $1}' || true
}

port_busy() { lsof -iTCP:"$1" -sTCP:LISTEN >/dev/null 2>&1; }

export GW_SECRET="${GW_SECRET:-galaxy-wars-local-dev-secret}"

PIDS=()
cleanup() {
  trap - EXIT INT TERM
  echo
  info "Shutting down…"
  for pid in "${PIDS[@]:-}"; do [ -n "$pid" ] && kill "$pid" 2>/dev/null || true; done
  wait 2>/dev/null || true
}
trap cleanup EXIT INT TERM

IP="$(lan_ip)"

case "$MODE" in
  dev)
    port_busy 8787 && fail "Port 8787 is already in use (another Galaxy Wars server running?). Stop it and retry."
    port_busy 5173 && fail "Port 5173 is already in use. Stop that process and retry."
    npm run dev -w server & PIDS+=($!)
    npm run dev -w client -- --clearScreen false & PIDS+=($!)
    sleep 2
    echo
    bold "🚀 Galaxy Wars is running"
    echo "   On this computer:  http://localhost:5173"
    [ -n "$IP" ] && echo "   On your phone:     http://$IP:5173   (same Wi-Fi)"
    echo "   Press Ctrl+C to stop."
    echo
    ( sleep 2; command -v open >/dev/null && open "http://localhost:5173" ) &
    wait
    ;;
  prod)
    PORT="${PORT:-8787}"
    port_busy "$PORT" && fail "Port $PORT is already in use."
    info "Building client…"
    npm run build -w client
    PORT="$PORT" npm start & PIDS+=($!)
    sleep 2
    echo
    bold "🚀 Galaxy Wars (production build) is running"
    echo "   On this computer:  http://localhost:$PORT"
    [ -n "$IP" ] && echo "   On your phone:     http://$IP:$PORT   (same Wi-Fi)"
    echo "   Press Ctrl+C to stop."
    echo
    wait
    ;;
  test)
    npm test
    npm run typecheck
    ;;
  *)
    fail "Unknown mode '$MODE'. Use: ./run.sh [dev|prod|test]"
    ;;
esac
