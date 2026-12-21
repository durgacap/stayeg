#!/bin/bash
# StayEg fast keep-alive watcher
# Restarts the dev server within ~60s if it dies, guards .env, AND keeps the
# South Indian voice service (port 3031) alive — without it Nitya falls back
# to the generic AI voice and the founder hears "the same old AI".
cd /home/z/my-project

LOOP=0
while true; do
  # 1. Guard .env (restore if overwritten by cleanup)
  SIZE=$(wc -c < .env 2>/dev/null || echo 0)
  if [ "$SIZE" -lt 900 ]; then
    cp .env.backup .env 2>/dev/null
  fi

  # 2. Check server health
  HTTP=$(curl -s -o /dev/null -w '%{http_code}' --noproxy '*' --max-time 5 http://127.0.0.1:3000/ 2>/dev/null)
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

  # 3. Keep the Indian voice service alive (fast curl check, restart if dead)
  VS=$(curl -s -o /dev/null -w '%{http_code}' --noproxy '*' --max-time 3 http://127.0.0.1:3031/health 2>/dev/null)
  if [ "$VS" != "200" ]; then
    ./scripts/ensure-voice-service.sh >/dev/null 2>&1
  fi

  # 4. Autonomous Tech Team — run one monitor cycle every ~6 loops (~4 min).
  #    The engine self-throttles, so calling it a bit early is harmless.
  LOOP=$((LOOP + 1))
  if [ $((LOOP % 6)) -eq 0 ]; then
    OPS_SECRET=$(grep "^ADMIN_SECRET=" .env 2>/dev/null | head -1 | cut -d= -f2-)
    if [ -n "$OPS_SECRET" ]; then
      curl -s --noproxy '*' --max-time 110 \
        -X POST http://127.0.0.1:3000/api/ops/tick \
        -H "Content-Type: application/json" \
        -H "x-admin-secret: $OPS_SECRET" \
        -o /dev/null 2>/dev/null || true
    fi
  fi

  sleep 40
done
