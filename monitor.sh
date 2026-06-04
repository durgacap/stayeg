#!/bin/bash
cd /home/z/my-project
LOG=/home/z/my-project/monitor.log
echo "$(date '+%Y-%m-%d %H:%M:%S') Monitor started" >> "$LOG"
while true; do
  HTTP=$(curl -s -o /dev/null --max-time 5 -w "%{http_code}" http://localhost:3000 2>/dev/null)
  if [ "$HTTP" != "200" ]; then
    echo "$(date '+%Y-%m-%d %H:%M:%S') HTTP=$HTTP - restarting" >> "$LOG"
    pkill -f "next-server" 2>/dev/null
    sleep 2
    setsid npx next start --port 3000 >> /home/z/my-project/prod.log 2>&1 < /dev/null &
    sleep 8
    VERIFY=$(curl -s -o /dev/null --max-time 5 -w "%{http_code}" http://localhost:3000 2>/dev/null)
    SIZE=$(curl -s -o /dev/null --max-time 5 -w "%{size_download}" http://localhost:3000 2>/dev/null)
    echo "$(date '+%Y-%m-%d %H:%M:%S') Restarted: HTTP=$VERIFY Size=$SIZE" >> "$LOG"
  fi
  sleep 30
done
