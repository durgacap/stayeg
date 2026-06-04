#!/bin/bash
cd /home/z/my-project
while true; do
  echo "$(date '+%Y-%m-%d %H:%M:%S') Starting prod server..." >> /home/z/my-project/prod-wrapper.log
  npx next start --port 3000 >> /home/z/my-project/prod-wrapper.log 2>&1
  EXIT_CODE=$?
  echo "$(date '+%Y-%m-%d %H:%M:%S') Exited with code $EXIT_CODE, restarting in 2s..." >> /home/z/my-project/prod-wrapper.log
  sleep 2
done
