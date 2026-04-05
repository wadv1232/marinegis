#!/bin/bash
# ============================================
# Maritime GIS - Health Check Script
# ============================================
# Checks all service health endpoints
# Run: bash scripts/healthcheck.sh
# ============================================

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'

ok()    { echo -e "  ${GREEN}PASS${NC} $*"; }
warn()  { echo -e "  ${YELLOW}WARN${NC} $*"; }
fail()  { echo -e "  ${RED}FAIL${NC} $*"; }

PROJECT_ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$PROJECT_ROOT"

ERRORS=0

echo ""
echo "============================================"
echo "  Maritime GIS - Health Check"
echo "============================================"
echo ""

# ---- Check 1: Processes ----
echo "[1/5] Process Check"
if lsof -i :3000 &> /dev/null; then
  ok "Next.js running on :3000"
else
  fail "Next.js NOT running on :3000"
  ERRORS=$((ERRORS + 1))
fi

if lsof -i :3003 &> /dev/null; then
  ok "Maritime Agent running on :3003"
else
  fail "Maritime Agent NOT running on :3003"
  ERRORS=$((ERRORS + 1))
fi

# ---- Check 2: Database ----
echo ""
echo "[2/5] Database Check"
if [ -f db/custom.db ]; then
  DB_SIZE=$(du -h db/custom.db | cut -f1)
  ok "Database file exists (${DB_SIZE})"
else
  fail "Database file NOT found at db/custom.db"
  ERRORS=$((ERRORS + 1))
fi

if [ -f .env ]; then
  ok ".env file exists"
else
  fail ".env file NOT found"
  ERRORS=$((ERRORS + 1))
fi

# ---- Check 3: Next.js endpoints ----
echo ""
echo "[3/5] Next.js API Check"
NEXTJS_ROOT=$(curl -s -o /dev/null -w "%{http_code}" http://localhost:3000/ 2>/dev/null || echo "000")
if [ "$NEXTJS_ROOT" = "200" ]; then
  ok "GET / -> $NEXTJS_ROOT"
else
  fail "GET / -> $NEXTJS_ROOT"
  ERRORS=$((ERRORS + 1))
fi

NEXTJS_NOTICES=$(curl -s -o /dev/null -w "%{http_code}" http://localhost:3000/api/maritime/notices?limit=1 2>/dev/null || echo "000")
if [ "$NEXTJS_NOTICES" = "200" ]; then
  ok "GET /api/maritime/notices -> $NEXTJS_NOTICES"
else
  fail "GET /api/maritime/notices -> $NEXTJS_NOTICES"
  ERRORS=$((ERRORS + 1))
fi

NEXTJS_STATS=$(curl -s -o /dev/null -w "%{http_code}" http://localhost:3000/api/maritime/stats 2>/dev/null || echo "000")
if [ "$NEXTJS_STATS" = "200" ]; then
  ok "GET /api/maritime/stats -> $NEXTJS_STATS"
else
  fail "GET /api/maritime/stats -> $NEXTJS_STATS"
  ERRORS=$((ERRORS + 1))
fi

# ---- Check 4: Mini-service endpoints ----
echo ""
echo "[4/5] Maritime Agent API Check"
AGENT_HEALTH=$(curl -s -o /dev/null -w "%{http_code}" http://localhost:3003/api/health 2>/dev/null || echo "000")
if [ "$AGENT_HEALTH" = "200" ]; then
  ok "GET /api/health -> $AGENT_HEALTH"
else
  fail "GET /api/health -> $AGENT_HEALTH"
  ERRORS=$((ERRORS + 1))
fi

AGENT_SOURCES=$(curl -s -o /dev/null -w "%{http_code}" http://localhost:3003/api/sources 2>/dev/null || echo "000")
if [ "$AGENT_SOURCES" = "200" ]; then
  ok "GET /api/sources -> $AGENT_SOURCES"
else
  fail "GET /api/sources -> $AGENT_SOURCES"
  ERRORS=$((ERRORS + 1))
fi

# ---- Check 5: Disk & Memory ----
echo ""
echo "[5/5] System Resources"
MEM_FREE=$(free -h 2>/dev/null | awk '/Mem:/{print $4}' || echo "N/A")
DISK_AVAIL=$(df -h . 2>/dev/null | awk 'NR==2{print $4}' || echo "N/A")
ok "Free memory: ${MEM_FREE}"
ok "Disk available: ${DISK_AVAIL}"

# ---- Summary ----
echo ""
echo "============================================"
if [ $ERRORS -eq 0 ]; then
  echo -e "  ${GREEN}All Checks Passed${NC}"
else
  echo -e "  ${RED}${ERRORS} Check(s) Failed${NC}"
fi
echo "============================================"
echo ""

exit $ERRORS
