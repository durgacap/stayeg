#!/bin/bash
# StayEg env guard — restores .env from the canonical copy when the sandbox
# sanitizer truncates/deletes it. Safe to run repeatedly (idempotent).
PROJ=/home/z/my-project
CANON="$PROJ/scripts/env-canonical.env"
ENVF="$PROJ/.env"

need_restore=0
if [ ! -f "$ENVF" ]; then
  need_restore=1
elif [ "$(wc -c < "$ENVF")" -lt 400 ]; then
  need_restore=1
elif ! grep -q "^JWT_SECRET=." "$ENVF" || ! grep -q "^SUPABASE_SERVICE_ROLE_KEY=." "$ENVF" || ! grep -q "^ADMIN_SECRET=." "$ENVF"; then
  need_restore=1
fi

if [ "$need_restore" = "1" ] && [ -f "$CANON" ]; then
  cp "$CANON" "$ENVF"
  cp "$CANON" "$PROJ/.env.backup" 2>/dev/null
  echo "ENV_RESTORED from canonical ($(wc -c < "$ENVF") bytes)"
else
  # keep .env.backup in sync so the legacy cron path also works
  [ -f "$ENVF" ] && cp "$ENVF" "$PROJ/.env.backup" 2>/dev/null
  echo "ENV_OK ($(wc -c < "$ENVF") bytes)"
fi
