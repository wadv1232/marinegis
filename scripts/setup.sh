#!/bin/bash
# ============================================
# Maritime GIS - Setup Script
# ============================================
# One-command initialization: install deps, init DB, seed data
# Run: bash scripts/setup.sh
# ============================================

set -e

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

info()  { echo -e "${BLUE}[INFO]${NC} $*"; }
ok()    { echo -e "${GREEN}[OK]${NC} $*"; }
warn()  { echo -e "${YELLOW}[WARN]${NC} $*"; }
fail()  { echo -e "${RED}[FAIL]${NC} $*"; exit 1; }

# Project root
PROJECT_ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$PROJECT_ROOT"

echo ""
echo "============================================"
echo "  Maritime GIS - Project Setup"
echo "============================================"
echo ""

# ---- Step 1: Check prerequisites ----
info "Step 1/5: Checking prerequisites..."

# Check Node.js
if command -v node &> /dev/null; then
  NODE_VERSION=$(node -v)
  ok "Node.js found: $NODE_VERSION"
else
  fail "Node.js is not installed. Install from https://nodejs.org/ (v18+)"
fi

# Check Bun
if command -v bun &> /dev/null; then
  BUN_VERSION=$(bun -v)
  ok "Bun found: v$BUN_VERSION"
else
  fail "Bun is not installed. Install with: curl -fsSL https://bun.sh/install | bash"
fi

# Check SQLite
if command -v sqlite3 &> /dev/null; then
  ok "SQLite3 found: $(sqlite3 --version)"
else
  warn "SQLite3 CLI not found (optional, for manual inspection)"
fi

# ---- Step 2: Install dependencies ----
echo ""
info "Step 2/5: Installing main project dependencies..."
if [ -d "node_modules" ]; then
  ok "node_modules exists, skipping install"
else
  if command -v bun &> /dev/null; then
    bun install || fail "Failed to install main dependencies"
  else
    npm install || fail "Failed to install main dependencies"
  fi
  ok "Main project dependencies installed"
fi

# ---- Step 3: Initialize database ----
echo ""
info "Step 3/5: Initializing database..."

# Ensure db directory exists
mkdir -p db

# Check .env file
if [ ! -f .env ]; then
  warn "No .env file found. Creating from .env.example..."
  if [ -f .env.example ]; then
    cp .env.example .env
    warn "Created .env from .env.example. Please review and update values!"
  else
    fail ".env.example not found. Cannot create .env"
  fi
else
  ok ".env file exists"
fi

# Push schema to database
npx prisma db push --skip-generate 2>&1 || fail "Failed to push database schema"
ok "Database schema pushed"

# Generate Prisma client
npx prisma generate 2>&1 || fail "Failed to generate Prisma client"
ok "Prisma client generated"

# ---- Step 4: Seed data ----
echo ""
info "Step 4/5: Seeding database..."
bun run src/lib/seed.ts 2>&1 || fail "Failed to seed database"
ok "Database seeded"

# ---- Step 5: Install mini-service dependencies ----
echo ""
info "Step 5/5: Installing mini-service dependencies..."
if [ -d "mini-services/maritime-agent/node_modules" ]; then
  ok "Mini-service node_modules exists, skipping install"
else
  cd mini-services/maritime-agent
  bun install || fail "Failed to install mini-service dependencies"
  cd "$PROJECT_ROOT"
  ok "Mini-service dependencies installed"
fi

# ---- Summary ----
echo ""
echo "============================================"
echo -e "  ${GREEN}Setup Complete!${NC}"
echo "============================================"
echo ""
info "Next steps:"
echo "  1. Start development: bash scripts/dev.sh"
echo "  2. Or start manually:"
echo "     Terminal 1: npm run dev          (Next.js on :3000)"
echo "     Terminal 2: cd mini-services/maritime-agent && bun run dev  (Agent on :3003)"
echo ""
info "Default admin: admin@maritime.com / admin123"
echo ""
