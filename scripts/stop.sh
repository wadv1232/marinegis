#!/bin/bash
# ============================================
# Maritime GIS - Stop All Services
# ============================================
# Stops Next.js and mini-service processes
# Run: bash scripts/stop.sh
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

echo ""
echo "============================================"
echo "  Maritime GIS - Stopping Services"
echo "============================================"
echo ""

# ---- Stop PM2 (if running) ----
if command -v pm2 &> /dev/null; then
  PM2_RUNNING=$(pm2 jlist 2>/dev/null | python3 -c "import sys,json; d=json.load(sys.stdin); print(len(d))" 2>/dev/null || echo "0")
  if [ "$PM2_RUNNING" != "0" ]; then
    info "Stopping PM2 processes..."
    pm2 stop all 2>/dev/null || true
    ok "PM2 processes stopped"
  else
    info "No PM2 processes running"
  fi
fi

# ---- Kill port 3000 ----
if lsof -i :3000 &> /dev/null; then
  info "Stopping Next.js on :3000..."
  lsof -ti :3000 | xargs kill -9 2>/dev/null || true
  sleep 1
  if lsof -i :3000 &> /dev/null; then
    warn "Could not stop process on :3000"
  else
    ok "Next.js stopped"
  fi
else
  info "No process on :3000"
fi

# ---- Kill port 3003 ----
if lsof -i :3003 &> /dev/null; then
  info "Stopping Maritime Agent on :3003..."
  lsof -ti :3003 | xargs kill -9 2>/dev/null || true
  sleep 1
  if lsof -i :3003 &> /dev/null; then
    warn "Could not stop process on :3003"
  else
    ok "Maritime Agent stopped"
  fi
else
  info "No process on :3003"
fi

echo ""
echo -e "${GREEN}Done.${NC} All services stopped."
echo ""
