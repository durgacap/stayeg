#!/bin/bash
# Ensures the StayEg dev server is up on :3000 (sandbox reaps background procs between calls)
cd /home/z/my-project
if [ "$(curl -s -o /dev/null -w '%{http_code}' --max-time 3 http://localhost:3000/)" != "200" ]; then
  ps -eo pid,cmd | grep -E 'next dev|next-server' | grep -v grep | awk '{print $1}' | xargs -r kill -9 2>/dev/null
  ./scripts/env-guard.sh >/dev/null 2>&1
  setsid nohup npx next dev -p 3000 > dev.log 2>&1 < /dev/null &
  for i in $(seq 1 30); do
    sleep 1
    [ "$(curl -s -o /dev/null -w '%{http_code}' --max-time 3 http://localhost:3000/)" = "200" ] && break
  done
fi
echo "SERVER_READY $(curl -s -o /dev/null -w '%{http_code}' http://localhost:3000/)"
