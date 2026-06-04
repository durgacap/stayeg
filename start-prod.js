const { spawn } = require('child_process');
const fs = require('fs');
const logFd = fs.openSync('/home/z/my-project/prod.log', 'w');
const child = spawn('npx', ['next', 'start', '--port', '3000'], {
  detached: true,
  stdio: ['ignore', logFd, logFd],
  env: { ...process.env, NODE_OPTIONS: '--max-old-space-size=512' }
});
child.unref();
console.log('Started PID:', child.pid);
