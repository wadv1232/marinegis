/**
 * PM2 Ecosystem Configuration
 * =============================
 * Usage:
 *   pm2 start ecosystem.config.cjs    # Start all services
 *   pm2 restart all                   # Restart all
 *   pm2 stop all                      # Stop all
 *   pm2 logs                          # View logs
 *   pm2 save                          # Save process list
 *   pm2 startup                       # Enable auto-restart on boot
 */

module.exports = {
  apps: [
    {
      name: 'maritime-gis',
      script: '.next/standalone/server.js',
      node_args: '--max-old-space-size=2048',
      instances: 1,
      autorestart: true,
      watch: false,
      max_memory_restart: '2G',
      env: {
        NODE_ENV: 'production',
        PORT: 3000,
      },
      env_production: {
        NODE_ENV: 'production',
        PORT: 3000,
      },
      // Log configuration
      log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
      error_file: './logs/maritime-gis-error.log',
      out_file: './logs/maritime-gis-out.log',
      merge_logs: true,
      max_restarts: 10,
      restart_delay: 5000,
    },
    {
      name: 'maritime-agent',
      script: 'mini-services/maritime-agent/index.ts',
      interpreter: 'bun',
      instances: 1,
      autorestart: true,
      watch: false,
      max_memory_restart: '1G',
      env: {
        PORT: 3003,
      },
      // Log configuration
      log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
      error_file: './logs/maritime-agent-error.log',
      out_file: './logs/maritime-agent-out.log',
      merge_logs: true,
      max_restarts: 10,
      restart_delay: 3000,
    },
  ],
};
