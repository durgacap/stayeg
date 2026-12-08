#!/bin/bash
# StayEg env guard — restores .env when the sandbox sanitizer truncates/deletes it.
# Priority: scripts/env-local.env (real secrets, gitignored) → scripts/env-canonical.env (repo-safe placeholders).
PROJ=/home/z/my-project
LOCAL="$PROJ/scripts/env-local.env"
CANON="$PROJ/scripts/env-canonical.env"
ENVF="$PROJ/.env"

SRC=""
if [ -f "$LOCAL" ] && grep -q "^SUPABASE_SERVICE_ROLE_KEY=sb_" "$LOCAL"; then
  SRC="$LOCAL"
elif [ -f "$CANON" ]; then
  SRC="$CANON"
fi

need_restore=0
if [ ! -f "$ENVF" ]; then
  need_restore=1
elif [ "$(wc -c < "$ENVF")" -lt 400 ]; then
  need_restore=1
elif ! grep -q "^JWT_SECRET=." "$ENVF" || ! grep -q "^SUPABASE_SERVICE_ROLE_KEY=sb_" "$ENVF" || ! grep -q "^ADMIN_SECRET=." "$ENVF"; then
  need_restore=1
fi

if [ "$need_restore" = "1" ] && [ -n "$SRC" ]; then
  cp "$SRC" "$ENVF"
  cp "$SRC" "$PROJ/.env.backup" 2>/dev/null
  echo "ENV_RESTORED ($(wc -c < "$ENVF") bytes)"
elif [ "$need_restore" = "1" ]; then
  # Broken env but nothing to restore from — NEVER say OK (keep-alive must not trust this).
  echo "ENV_BROKEN_NO_SOURCE ($(wc -c < "$ENVF" 2>/dev/null || echo 0) bytes)"
else
  [ -f "$ENVF" ] && cp "$ENVF" "$PROJ/.env.backup" 2>/dev/null
  echo "ENV_OK ($(wc -c < "$ENVF") bytes)"
fi
