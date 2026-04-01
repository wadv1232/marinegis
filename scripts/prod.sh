#!/bin/bash
# ============================================
# Maritime GIS - Production Startup Script
# ============================================
# Starts both services in production mode with PM2
# Run: bash scripts/prod.sh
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
echo "  Maritime GIS - Production Start"
echo "============================================"
echo ""

# ---- Check prerequisites ----
command -v node &> /dev/null  || fail "Node.js not found"
command -v bun &> /dev/null  || fail "Bun not found"
command -v pm2 &> /dev/null  || {
  warn "PM2 not found. Installing..."
  npm install -g pm2 || fail "Failed to install PM2"
  ok "PM2 installed"
}

# ---- Build Next.js ----
info "Building Next.js (standalone mode)..."
npm run build || fail "Next.js build failed"
ok "Build complete"

# ---- Start PM2 ----
info "Starting services with PM2..."

if [ -f ecosystem.config.cjs ]; then
  pm2 start ecosystem.config.cjs
else
  # Start without ecosystem config
  pm2 start .next/standalone/server.js \
    --name maritime-gis \
    --node-args="--max-old-space-size=2048" \
    --env production || warn "Failed to start maritime-gis"

  cd mini-services/maritime-agent
  pm2 start index.ts \
    --name maritime-agent \
    --interpreter bun || warn "Failed to start maritime-agent"
  cd "$PROJECT_ROOT"
fi

ok "Services started"

# ---- Show status ----
echo ""
pm2 status
echo ""

# ---- Verify ----
info "Verifying services..."
sleep 3

NEXTJS_STATUS=$(curl -s -o /dev/null -w "%{http_code}" http://localhost:3000/ 2>/dev/null || echo "000")
AGENT_STATUS=$(curl -s -o /dev/null -w "%{http_code}" http://localhost:3003/api/health 2>/dev/null || echo "000")

if [ "$NEXTJS_STATUS" = "200" ]; then
  ok "Next.js: HTTP $NEXTJS_STATUS"
else
  warn "Next.js: HTTP $NEXTJS_STATUS (may still be starting)"
fi

if [ "$AGENT_STATUS" = "200" ]; then
  ok "Maritime Agent: HTTP $AGENT_STATUS"
else
  warn "Maritime Agent: HTTP $AGENT_STATUS (may still be starting)"
fi

echo ""
info "Useful commands:"
echo "  pm2 logs              - View logs"
echo "  pm2 status            - Check status"
echo "  pm2 restart all       - Restart all"
echo "  pm2 stop all          - Stop all"
echo "  pm2 save              - Save process list"
echo "  pm2 startup           - Setup auto-restart on boot"
echo ""
