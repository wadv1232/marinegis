#!/bin/bash
# ============================================
# Maritime GIS - Development Startup Script
# ============================================
# Starts both Next.js and mini-service in development mode
# Run: bash scripts/dev.sh
# ============================================

set -e

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

info()  { echo -e "${BLUE}[INFO]${NC} $*"; }
ok()    { echo -e "${GREEN}[OK]${NC} $*"; }
warn()  { echo -e "${YELLOW}[WARN]${NC} $*"; }
fail()  { echo -e "${RED}[FAIL]${NC} $*"; exit 1; }

PROJECT_ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$PROJECT_ROOT"

echo ""
echo "============================================"
echo "  Maritime GIS - Dev Environment"
echo "============================================"
echo ""

# ---- Check prerequisites ----
command -v node &> /dev/null  || fail "Node.js not found"
command -v bun &> /dev/null  || fail "Bun not found"

# Check .env
if [ ! -f .env ]; then
  warn "No .env file found!"
  info "Run 'bash scripts/setup.sh' first to initialize the project."
  exit 1
fi

# Check database exists
if [ ! -f db/custom.db ]; then
  warn "Database not found at db/custom.db"
  info "Run 'bash scripts/setup.sh' first to initialize the database."
  exit 1
fi

# Check ports are available
check_port() {
  local port=$1
  if lsof -i :"$port" &> /dev/null; then
    warn "Port $port is already in use. Process:"
    lsof -i :"$port" | head -5
    echo ""
    read -p "  Kill process on port $port and continue? [y/N] " -n 1 -r
    echo ""
    if [[ $REPLY =~ ^[Yy]$ ]]; then
      lsof -ti :"$port" | xargs kill -9 2>/dev/null
      ok "Port $port freed"
    else
      fail "Port $port is occupied. Please stop the conflicting process first."
    fi
  fi
}

check_port 3000
check_port 3003

# ---- Cleanup background processes on exit ----
CHILD_PIDS=()
cleanup() {
  echo ""
  info "Shutting down..."
  for pid in "${CHILD_PIDS[@]}"; do
    kill "$pid" 2>/dev/null || true
  done
  ok "All services stopped"
  exit 0
}
trap cleanup SIGINT SIGTERM

# ---- Start Next.js ----
info "Starting Next.js dev server on :3000..."
npm run dev &
CHILD_PIDS+=($!)
sleep 3

# Verify Next.js started
if curl -s -o /dev/null -w "%{http_code}" http://localhost:3000/ 2>/dev/null | grep -q "200"; then
  ok "Next.js is running on http://localhost:3000"
else
  # Give it more time (Next.js can be slow on first compile)
  warn "Waiting for Next.js to compile..."
  sleep 5
  if curl -s -o /dev/null -w "%{http_code}" http://localhost:3000/ 2>/dev/null | grep -q "200"; then
    ok "Next.js is running on http://localhost:3000"
  else
    warn "Next.js may still be compiling. Check logs above."
  fi
fi

# ---- Start mini-service ----
info "Starting maritime-agent service on :3003..."
cd mini-services/maritime-agent
bun run dev &
CHILD_PIDS+=($!)
cd "$PROJECT_ROOT"
sleep 2

# Verify mini-service started
if curl -s -o /dev/null -w "%{http_code}" http://localhost:3003/api/health 2>/dev/null | grep -q "200"; then
  ok "Maritime agent is running on http://localhost:3003"
else
  warn "Maritime agent may still be starting. Check logs above."
fi

# ---- Done ----
echo ""
echo "============================================"
echo -e "  ${GREEN}Dev Environment Running${NC}"
echo "============================================"
echo ""
info "Services:"
echo "  Next.js:      http://localhost:3000"
echo "  Agent API:    http://localhost:3003"
echo "  Health Check: http://localhost:3003/api/health"
echo ""
info "Press Ctrl+C to stop all services"
echo ""

# Wait for all background processes
wait
