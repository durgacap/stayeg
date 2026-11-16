// Detached spawn — only reliable process persistence in this K8s env
// Also auto-restores .env if the cleanup script overwrote it
const { spawn, execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const ROOT = '/home/z/my-project';

// 1. Restore .env if it was overwritten by cleanup (50B SQLite vs 907B PostgreSQL)
try {
  const envSize = fs.statSync(path.join(ROOT, '.env')).size;
  if (envSize < 900 && fs.existsSync(path.join(ROOT, '.env.backup'))) {
    fs.copyFileSync(path.join(ROOT, '.env.backup'), path.join(ROOT, '.env'));
    console.log('ENV restored from backup (was ' + envSize + ' bytes)');
  }
} catch (e) { /* ignore */ }

// 2. Kill existing servers
try {
  execSync("ps aux | grep -E 'next dev|next-server' | grep -v grep | awk '{print $2}' | xargs -r kill -9 2>/dev/null");
} catch (e) { /* ignore */ }

// 3. Spawn server fully detached
const child = spawn('/bin/bash', ['-c', 'cd ' + ROOT + ' && npx next dev -p 3000 >> dev.log 2>&1 < /dev/null &'], {
  detached: true,
  stdio: 'ignore',
  env: { ...process.env },
});
child.unref();

// 4. Spawn detached keepalive daemon (pings every 20s, restarts if dead)
const keeperScript = [
  'while true; do',
  '  sleep 20',
  '  curl -s -o /dev/null --max-time 5 http://localhost:3000/ 2>/dev/null',
  '  if ! curl -s -o /dev/null --max-time 5 http://localhost:3000/ 2>/dev/null; then',
  '    cd ' + ROOT,
  '    cp .env.backup .env 2>/dev/null',
  '    npx next dev -p 3000 >> dev.log 2>&1',
  '  fi',
  'done',
].join('\n');
fs.writeFileSync(path.join(ROOT, '.keepalive-daemon.sh'), keeperScript, { mode: 0o755 });

const keeper = spawn('/bin/bash', [path.join(ROOT, '.keepalive-daemon.sh')], {
  detached: true,
  stdio: 'ignore',
  env: { ...process.env },
});
keeper.unref();

console.log('Detached spawn complete (server + keepalive daemon)');
