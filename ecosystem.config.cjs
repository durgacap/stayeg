module.exports = {
  apps: [{
    name: 'stayeg',
    script: 'npx',
    args: 'next start --port 3000',
    cwd: '/home/z/my-project',
    watch: false,
    env: { NODE_ENV: 'production', NODE_OPTIONS: '--max-old-space-size=4096' },
    max_memory_restart: '512M',
    restart_delay: 3000,
    max_restarts: 100,
    exp_backoff_restart_delay: 1000,
  }]
};
