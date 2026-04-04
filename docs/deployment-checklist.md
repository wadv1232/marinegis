# Deployment Checklist
# ====================

## Development Environment

### Prerequisites
- [ ] Node.js >= 18 installed (`node -v`)
- [ ] Bun >= 1.0 installed (`bun -v`)
- [ ] SQLite3 CLI available (optional, for manual inspection)
- [ ] Git installed

### Setup (First Time)
- [ ] Clone repository: `git clone <repo-url> && cd my-project`
- [ ] Copy environment config: `cp .env.example .env`
- [ ] Edit `.env` and set all required values (DATABASE_URL, NEXTAUTH_SECRET, NEXTAUTH_URL)
- [ ] Run setup: `bash scripts/setup.sh`
  - [ ] Main dependencies installed (`bun install`)
  - [ ] Prisma client generated (`prisma generate`)
  - [ ] Database schema pushed (`prisma db push`)
  - [ ] Seed data imported (`bun run src/lib/seed.ts`)
  - [ ] Mini-service dependencies installed

### Start Development
- [ ] Option A: `bash scripts/dev.sh` (starts both services)
- [ ] Option B: Manual start
  - [ ] Terminal 1: `npm run dev` (Next.js :3000)
  - [ ] Terminal 2: `cd mini-services/maritime-agent && bun run dev` (Agent :3003)

### Verify Development
- [ ] Next.js loads: `curl -s http://localhost:3000/` returns 200
- [ ] Maritime notices API: `curl -s http://localhost:3000/api/maritime/notices?limit=1` returns 200
- [ ] Stats API: `curl -s http://localhost:3000/api/maritime/stats` returns 200
- [ ] Admin stats API: `curl -s http://localhost:3000/api/admin/stats` returns 200
- [ ] Agent health: `curl -s http://localhost:3003/api/health` returns 200 with sources count
- [ ] Agent sources: `curl -s http://localhost:3003/api/sources` returns 15 sources
- [ ] Login works: Navigate to site, click Login, use admin@maritime.com / admin123

---

## Production Environment

### Pre-Deployment
- [ ] Code pushed to main branch
- [ ] All tests pass
- [ ] `npm run lint` shows 0 errors, 0 warnings
- [ ] Database migration ready (if schema changed)
- [ ] Production `.env` configured
  - [ ] `DATABASE_URL` set to production path or PostgreSQL URL
  - [ ] `NEXTAUTH_SECRET` set to a strong random string (32+ chars)
  - [ ] `NEXTAUTH_URL` set to production domain (e.g., https://maritime.example.com)
  - [ ] `AGENT_SERVICE_URL` set correctly
- [ ] Default admin password changed

### Build
- [ ] Clean previous build: `rm -rf .next`
- [ ] Build: `npm run build`
  - [ ] Output: `.next/standalone/` directory created
  - [ ] Static assets copied: `.next/standalone/.next/static/`
  - [ ] Public directory copied: `.next/standalone/public/`

### Database
- [ ] Database backup created before migration
- [ ] Schema migration applied: `npx prisma migrate deploy` (or `npx prisma db push`)
- [ ] Prisma client regenerated: `npx prisma generate`
- [ ] Seed data verified (admin user exists)

### Service Startup
- [ ] Option A: PM2 (recommended)
  - [ ] PM2 installed globally: `npm install -g pm2`
  - [ ] Start: `pm2 start ecosystem.config.cjs`
  - [ ] Verify: `pm2 status` shows both apps as "online"
  - [ ] Save: `pm2 save`
  - [ ] Auto-restart on boot: `pm2 startup`
- [ ] Option B: Systemd
  - [ ] Service files created for maritime-gis and maritime-agent
  - [ ] Services enabled: `systemctl enable maritime-gis maritime-agent`
  - [ ] Services started: `systemctl start maritime-gis maritime-agent`

### Reverse Proxy
- [ ] Caddy configured (or Nginx, see docs/05-deployment.md)
  - [ ] SSL/TLS certificate configured (Caddy auto-provisions Let's Encrypt)
  - [ ] Proxy passes to localhost:3000
  - [ ] Headers set: Host, X-Forwarded-For, X-Forwarded-Proto, X-Real-IP
  - [ ] WebSocket support (for future features)

### Post-Deployment Verification
- [ ] Run healthcheck: `bash scripts/healthcheck.sh`
- [ ] All API endpoints respond with 200
- [ ] Agent health endpoint returns correct data
- [ ] Login/logout works on production domain
- [ ] Map loads with ESRI Ocean + OpenSeaMap tiles
- [ ] Notices display correctly on map and in list

---

## Ongoing Operations

### Monitoring
- [ ] Health checks configured (cron or monitoring service)
  - [ ] `curl -f http://localhost:3000/` every 60s
  - [ ] `curl -f http://localhost:3003/api/health` every 60s
- [ ] PM2 monitoring: `pm2 monit`
- [ ] Log aggregation configured (optional)
- [ ] Error alerting configured (optional)

### Log Management
- [ ] PM2 log rotation installed: `pm2 install pm2-logrotate`
- [ ] Log retention policy configured (7 days recommended)
- [ ] `logs/` directory in .gitignore (not tracked)

### Backup Strategy
- [ ] Database backup scheduled (daily recommended)
  - [ ] SQLite: `cp db/custom.db backups/custom.db.$(date +%Y%m%d)`
  - [ ] PostgreSQL: `pg_dump maritime_gis > backups/maritime_gis_$(date +%Y%m%d).sql`
- [ ] Backup retention policy (keep last 30 days)
- [ ] Backup restoration tested

### Updates
- [ ] Update procedure documented
  ```bash
  git pull origin main
  npm install
  npx prisma migrate deploy   # If schema changed
  npm run build
  pm2 restart maritime-gis
  cd mini-services/maritime-agent && bun install && cd -
  pm2 restart maritime-agent
  ```
- [ ] Rollback procedure documented

### Security
- [ ] Firewall configured (only ports 80/443 exposed)
- [ ] Mini-service (3003) NOT exposed externally
- [ ] SSH key authentication (no password login)
- [ ] Regular security updates applied
- [ ] Rate limiting configured (reverse proxy level)

---

## Quick Reference

| Command | Description |
|---------|-------------|
| `bash scripts/setup.sh` | First-time project setup |
| `bash scripts/dev.sh` | Start development environment |
| `bash scripts/prod.sh` | Start production with PM2 |
| `bash scripts/stop.sh` | Stop all services |
| `bash scripts/healthcheck.sh` | Run health checks |
| `npm run dev` | Next.js dev only |
| `npm run build` | Production build |
| `npm run lint` | ESLint check |
| `npm run db:push` | Push schema to DB |
| `npm run db:generate` | Generate Prisma client |
| `bun run src/lib/seed.ts` | Seed admin user |
| `pm2 status` | Check PM2 services |
| `pm2 logs` | View PM2 logs |
| `pm2 restart all` | Restart all services |
