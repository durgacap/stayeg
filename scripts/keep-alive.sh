#!/bin/bash
# StayEg fast keep-alive watcher
# Restarts the dev server within ~60s if it dies, and guards .env
cd /home/z/my-project

while true; do
  # 1. Guard .env (restore if overwritten by cleanup)
  SIZE=$(wc -c < .env 2>/dev/null || echo 0)
  if [ "$SIZE" -lt 900 ]; then
    cp .env.backup .env 2>/dev/null
  fi

  # 2. Check server health
  HTTP=$(curl -s -o /dev/null -w '%{http_code}' --max-time 5 http://localhost:3000/ 2>/dev/null)
  if [ "$HTTP" != "200" ]; then
    # Kill any stale/zombie next processes holding port 3000
    ps aux | grep -E 'next dev|next-server' | grep -v grep | awk '{print $2}' | xargs -r kill -9 2>/dev/null
    sleep 1
    # Ensure env is good before restart
    SIZE2=$(wc -c < .env 2>/dev/null || echo 0)
    if [ "$SIZE2" -lt 900 ]; then
      cp .env.backup .env 2>/dev/null
    fi
    # Restart
    nohup npx next dev -p 3000 >> dev.log 2>&1 &
    sleep 20
  fi

  sleep 40
done
