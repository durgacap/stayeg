#!/bin/bash
# Ensures the StayEg voice service (free South Indian neural TTS) is up on :3031.
# The sandbox reaps background processes between sessions — without this guard
# Nitya silently loses her Indian voice and falls back to the generic SDK voice
# (the founder hears "the same old AI voice"). Checked by keep-alive + env-guard.
PROJ=/home/z/my-project
VS_DIR="$PROJ/mini-services/voice-service"
LOG="$VS_DIR/voice-service.log"

if [ "$(curl -s -o /dev/null -w '%{http_code}' --noproxy '*' --max-time 3 http://127.0.0.1:3031/health 2>/dev/null)" = "200" ]; then
  echo "VOICE_OK"
  exit 0
fi

# Stale process holding the port without answering? Kill it before restarting.
# NOTE: match ONLY the actual node process ("node index.ts") — never the script
# itself or the invoking shell (their cmdlines contain "voice-service" too, and
# a broad pattern made this script kill its own process, exit 137).
pgrep -f '^node index\.ts$' | xargs -r kill -9 2>/dev/null
pgrep -f 'node index\.ts' | xargs -r kill -9 2>/dev/null

cd "$VS_DIR"
[ -d node_modules ] || npm install --no-audit --no-fund >/dev/null 2>&1
setsid nohup node index.ts >> "$LOG" 2>&1 < /dev/null &

for i in $(seq 1 15); do
  sleep 1
  if [ "$(curl -s -o /dev/null -w '%{http_code}' --noproxy '*' --max-time 3 http://127.0.0.1:3031/health 2>/dev/null)" = "200" ]; then
    echo "VOICE_STARTED"
    exit 0
  fi
done

echo "VOICE_FAIL"
tail -5 "$LOG" 2>/dev/null
exit 1
