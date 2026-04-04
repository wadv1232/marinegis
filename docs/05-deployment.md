# 部署指南

> **适用版本**: v2.0  
> **更新日期**: 2025-07-12  

---

## 1. 前置要求

### 1.1 软件依赖

| 工具 | 最低版本 | 用途 | 安装方式 |
|------|---------|------|---------|
| Node.js | ≥ 18 | Next.js 运行时 | [nodejs.org](https://nodejs.org/) |
| Bun | ≥ 1.0 | Agent 采集服务运行时 | `curl -fsSL https://bun.sh/install \| bash` |
| Git | ≥ 2.0 | 代码管理 | 系统包管理器 |
| Caddy | ≥ 2.0 | 反向代理（生产环境可选） | [caddyserver.com](https://caddyserver.com/) |

### 1.2 硬件要求

| 环境 | CPU | 内存 | 磁盘 |
|------|-----|------|------|
| 开发环境 | 2核 | 4GB | 10GB |
| 生产环境 | 4核+ | 8GB+ | 50GB+（含数据库增长空间） |

---

## 2. 环境配置

### 2.1 环境变量

在项目根目录创建 `.env` 文件：

```bash
# 数据库连接（SQLite 文件路径）
DATABASE_URL=file:/home/z/my-project/db/custom.db

# NextAuth 认证配置
NEXTAUTH_SECRET=your-secret-key-change-in-production    # 生产环境务必更换！
NEXTAUTH_URL=http://localhost:3000                        # 生产环境改为实际域名

# Agent 服务地址（Next.js 内部调用）
AGENT_SERVICE_URL=http://localhost:3003

# 可选：AI SDK 配置
# Z_AI_API_KEY=your-api-key
```

**关键说明**:
- `DATABASE_URL` 必须使用绝对路径
- `NEXTAUTH_SECRET` 生产环境必须使用强随机字符串（建议 32+ 字符）
- `NEXTAUTH_URL` 生产环境必须与实际访问域名一致（影响 OAuth 回调）

### 2.2 生成安全密钥

```bash
# 生成 NEXTAUTH_SECRET
openssl rand -base64 32
```

---

## 3. 数据库初始化

### 3.1 安装依赖

```bash
# 主项目依赖
npm install

# Prisma 生成客户端
npx prisma generate
```

### 3.2 初始化数据库

```bash
# 方式一：db push（推荐，快速同步 schema）
npx prisma db push

# 方式二：migrate（生产环境推荐，版本化迁移）
npx prisma migrate dev --name init
```

### 3.3 数据库种子

```bash
# 创建默认管理员账号
bun run src/lib/seed.ts
```

默认管理员: `admin@maritime.com` / `admin123`

### 3.4 验证数据库

```bash
# 打开 Prisma Studio 查看数据
npx prisma studio
# 浏览器访问 http://localhost:5555
```

### 3.5 数据库文件

- 路径: `db/custom.db`
- 格式: SQLite 3
- 备份: 直接复制文件即可

```bash
# 备份数据库
cp db/custom.db db/custom.db.backup.$(date +%Y%m%d)

# 恢复数据库
cp db/custom.db.backup.20250712 db/custom.db
```

---

## 4. 启动服务

### 4.1 开发环境

```bash
# 终端1: 启动 Next.js 主服务 (端口 3000)
npm run dev
# 输出: ✓ Ready on http://localhost:3000

# 终端2: 启动 Agent 采集服务 (端口 3003)
cd mini-services/maritime-agent
bun run dev
# 输出: Maritime Agent Service running at http://localhost:3003
```

### 4.2 验证服务

```bash
# 验证 Next.js 主服务
curl -s http://localhost:3000/ | head -20

# 验证 Agent 服务健康检查
curl -s http://localhost:3003/api/health | python3 -m json.tool
# 预期输出:
# {
#   "success": true,
#   "status": "running",
#   "availableSources": 15,
#   "registeredParsers": 4
# }

# 验证 API 端点
curl -s http://localhost:3000/api/maritime/notices?limit=1 | python3 -m json.tool
curl -s http://localhost:3000/api/maritime/stats | python3 -m json.tool
curl -s http://localhost:3000/api/admin/stats | python3 -m json.tool
```

### 4.3 停止服务

在各自终端按 `Ctrl+C` 停止。

---

## 5. 生产环境部署

### 5.1 构建项目

```bash
# 构建 Next.js（standalone 模式）
npm run build
# 输出: .next/standalone/ 目录

# 确保静态资源复制到 standalone
cp -r .next/static .next/standalone/.next/
cp -r public .next/standalone/
```

### 5.2 启动生产服务

```bash
# 启动 Next.js 生产服务
npm run start
# 或直接:
NODE_ENV=production bun .next/standalone/server.js

# 启动 Agent 采集服务（生产模式）
cd mini-services/maritime-agent
bun run start   # 即 bun index.ts
```

### 5.3 使用 PM2 进程管理（推荐）

```bash
# 安装 PM2
npm install -g pm2

# 启动 Next.js
pm2 start .next/standalone/server.js --name maritime-gis --node-args="--max-old-space-size=2048"

# 启动 Agent 服务
cd mini-services/maritime-agent
pm2 start index.ts --name maritime-agent --interpreter bun

# 查看状态
pm2 status
pm2 logs

# 设置开机自启
pm2 startup
pm2 save
```

### 5.4 PM2 Ecosystem 配置文件

创建 `ecosystem.config.cjs`:

```javascript
module.exports = {
  apps: [
    {
      name: 'maritime-gis',
      script: '.next/standalone/server.js',
      node_args: '--max-old-space-size=2048',
      env: {
        NODE_ENV: 'production',
        PORT: 3000,
        DATABASE_URL: 'file:/home/z/my-project/db/custom.db',
        NEXTAUTH_SECRET: 'your-production-secret',
        NEXTAUTH_URL: 'https://your-domain.com',
      },
    },
    {
      name: 'maritime-agent',
      script: 'mini-services/maritime-agent/index.ts',
      interpreter: 'bun',
      env: {
        PORT: 3003,
      },
    },
  ],
};
```

使用:
```bash
pm2 start ecosystem.config.cjs
```

---

## 6. 反向代理配置

### 6.1 Caddy 配置

项目根目录已包含 `Caddyfile`，适用于 sandbox 环境。生产环境参考以下配置：

```
maritime.example.com {
    # SSL 自动配置（Caddy 自动获取 Let's Encrypt 证书）
    
    # Next.js 主服务
    reverse_proxy localhost:3000 {
        header_up Host {host}
        header_up X-Forwarded-For {remote_host}
        header_up X-Forwarded-Proto {scheme}
        header_up X-Real-IP {remote_host}
    }
}
```

多服务配置（如需分开暴露 Agent 服务）:

```
maritime.example.com {
    # Next.js 主服务
    reverse_proxy /api/maritime/sources* localhost:3003
    reverse_proxy localhost:3000
}
```

### 6.2 Nginx 配置参考

```nginx
server {
    listen 80;
    server_name maritime.example.com;
    
    # 重定向到 HTTPS
    return 301 https://$server_name$request_uri;
}

server {
    listen 443 ssl http2;
    server_name maritime.example.com;
    
    ssl_certificate /etc/letsencrypt/live/maritime.example.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/maritime.example.com/privkey.pem;
    
    # Next.js 主服务
    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_cache_bypass $http_upgrade;
    }
    
    # Agent 服务代理（内部）
    location /api/maritime/sources/ {
        proxy_pass http://127.0.0.1:3003;
        proxy_set_header Host $host;
        proxy_read_timeout 300s;  # Agent 运行可能耗时较长
    }
}
```

---

## 7. 数据库迁移（SQLite → PostgreSQL）

生产环境如需迁移到 PostgreSQL：

### 7.1 修改 Prisma 配置

```prisma
// prisma/schema.prisma
datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}
```

### 7.2 修改环境变量

```bash
DATABASE_URL=postgresql://user:password@localhost:5432/maritime_gis
```

### 7.3 执行迁移

```bash
npx prisma migrate dev --name init
npx prisma generate
bun run src/lib/seed.ts
```

---

## 8. 运维操作

### 8.1 日志查看

```bash
# Next.js 日志
pm2 logs maritime-gis --lines 100

# Agent 服务日志
pm2 logs maritime-agent --lines 100

# 系统日志
journalctl -u maritime-gis -f    # 如果使用 systemd
```

### 8.2 数据库备份

```bash
# SQLite 备份（定时任务）
0 2 * * * cp /home/z/my-project/db/custom.db /backup/custom.db.$(date +\%Y\%m\%d)

# PostgreSQL 备份
pg_dump maritime_gis > /backup/maritime_gis_$(date +%Y%m%d).sql
```

### 8.3 代码更新

```bash
git pull origin main

# 主项目
npm install
npm run build
pm2 restart maritime-gis

# Agent 服务
cd mini-services/maritime-agent && bun install
pm2 restart maritime-agent

# 数据库迁移（如有变更）
npx prisma migrate deploy
```

### 8.4 健康检查

```bash
# Next.js 主服务
curl -f http://localhost:3000/ && echo "OK" || echo "FAIL"

# Agent 服务
curl -f http://localhost:3003/api/health && echo "OK" || echo "FAIL"
```

---

## 9. 常见问题

### Q: Agent 服务启动后无法访问？
确认 Bun 进程正在运行且监听正确端口：
```bash
lsof -i :3003
# 或
curl http://127.0.0.1:3003/api/health
```

### Q: 数据库文件权限问题？
```bash
chmod 644 db/custom.db
```

### Q: Next.js 构建失败？
```bash
# 清理缓存后重新构建
rm -rf .next
npm run build
```

### Q: Agent 采集超时？
- 检查网络连接（z-ai-web-dev-sdk 需要访问外部API）
- 增加超时时间（mini-service 已设置 `idleTimeout: 255`）
- 查看 Agent 服务日志了解具体错误

### Q: ESLint 报错？
```bash
npm run lint
# 应输出: 0 errors, 0 warnings
```
