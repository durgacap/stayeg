#!/bin/bash
# Watchdog: auto-restarts Next.js prod server on port 3000
while true; do
  if ! ss -tlnp 2>/dev/null | grep -q ":3000 "; then
    echo "$(date): Port 3000 free, starting prod server..." >> /home/z/my-project/watchdog.log
    cd /home/z/my-project && NODE_OPTIONS='--max-old-space-size=512' nohup npx next start --port 3000 > /home/z/my-project/prod.log 2>&1 & disown
    sleep 15
    # Verify
    RESP=$(curl -s -o /dev/null --max-time 10 -w "%{http_code}:%{size_download}" http://localhost:3000)
    echo "$(date): Response: $RESP" >> /home/z/my-project/watchdog.log
  fi
  sleep 30
done
