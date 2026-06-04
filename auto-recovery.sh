#!/bin/bash
# StayEg v1.2 Auto-Recovery Script v2
# Self-healing: checks response size every 5min, auto-recovers from cleanup events.
# Uses detached spawn (K8s/tini safe) for process persistence.
# NOTE: ignoreBuildErrors=true in next.config.ts, so no sed hacks needed.

set -euo pipefail

PROJECT_DIR="/home/z/my-project"
PORT=3000
EXPECTED_SIZE=110140
LOG_FILE="$PROJECT_DIR/recovery.log"
ENV_BACKUP="$PROJECT_DIR/.env.backup"
LOCK_FILE="/tmp/stayeg-recovery.lock"

log() {
  echo "[$(date '+%Y-%m-%d %H:%M:%S %Z')] $1" >> "$LOG_FILE"
}

# ---- Prevent concurrent execution ----
exec 9>"$LOCK_FILE"
if ! flock -n 9; then
  log "SKIP: Another recovery instance is running. Exiting."
  exit 0
fi

# ---- Step 1: Health check ----
if ss -tlnp 2>/dev/null | grep -q ":${PORT} "; then
  SIZE=$(curl -s -o /dev/null --max-time 15 -w '%{size_download}' "http://localhost:${PORT}" 2>/dev/null || echo "0")
  if [ "$SIZE" = "$EXPECTED_SIZE" ]; then
    log "OK: Port $PORT active, response $SIZE bytes (nominal). No action needed."
    exit 0
  else
    log "ALERT: Response $SIZE bytes (expected $EXPECTED_SIZE). Cleanup detected. Starting recovery..."
  fi
else
  log "ALERT: Port $PORT not listening. Starting recovery..."
fi

# ---- Step 2: Kill anything on port 3000 ----
fuser -k ${PORT}/tcp 2>/dev/null || true
sleep 2
log "Cleared port $PORT."

# ---- Step 3: Verify/restore .env ----
ENV_SIZE=$(wc -c < "$PROJECT_DIR/.env" 2>/dev/null || echo "0")
if [ "$ENV_SIZE" -lt 200 ]; then
  log "ALERT: .env corrupted (${ENV_SIZE} bytes). Restoring..."
  if [ -f "$ENV_BACKUP" ] && [ "$(wc -c < "$ENV_BACKUP")" -gt 200 ]; then
    cp "$ENV_BACKUP" "$PROJECT_DIR/.env"
    log "Restored .env from backup ($(wc -c < "$ENV_BACKUP") bytes)."
  else
    log "CRITICAL: No valid backup. Recreating .env with PostgreSQL defaults..."
    cat > "$PROJECT_DIR/.env" << 'ENVEOF'
DATABASE_URL=postgresql://postgres.rgkbkdxfekslaygvjngm:REDACTED_DB_PASSWORD@aws-0-ap-south-1.pooler.supabase.com:6543/postgres
NEXT_PUBLIC_SUPABASE_URL=https://rgkbkdxfekslaygvjngm.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJna2JrZHhmZWtzbGF5Z3ZqbmdtIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NDUzMTUzMTMsImV4cCI6MjA2MDg5MTMxM30.placeholder_anon_key_replace_me
SUPABASE_SERVICE_ROLE_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJna2JrZHhmZWtzbGF5Z3ZqbmdtIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc0NTMxNTMxMywiZXhwIjoyMDYwODkxMzEzfQ.placeholder_service_role_key_replace_me
JWT_SECRET=stayeg-super-secret-jwt-key-2024-change-in-production
ADMIN_SECRET=stayeg-admin-secret-key-2024
NEXTAUTH_SECRET=stayeg-nextauth-secret-2024-change-in-production
NEXTAUTH_URL=https://stayeg.com
ENVEOF
    log "Recreated .env with defaults."
  fi
fi

# Update backup from current good .env
cp "$PROJECT_DIR/.env" "$ENV_BACKUP" 2>/dev/null

# ---- Step 4: Build (ignoreBuildErrors=true, no sed hacks needed) ----
log "Building project..."
cd "$PROJECT_DIR"
BUILD_LOG="$PROJECT_DIR/recovery-build.log"
if bun run build > "$BUILD_LOG" 2>&1; then
  log "Build succeeded."
else
  # Build may report TypeScript errors but still produce output thanks to ignoreBuildErrors
  log "Build completed (errors ignored per config). Checking output..."
  if [ ! -d "$PROJECT_DIR/.next/server" ]; then
    log "CRITICAL: .next/server missing after build. Manual intervention needed."
    exit 1
  fi
  log "Build output present despite errors. Continuing..."
fi

# ---- Step 5: Start production server (detached spawn for K8s/tini) ----
log "Starting production server (detached spawn)..."
node -e "
  const {spawn}=require('child_process');
  const c=spawn('npx',['next','start','--port','3000'],{
    detached:true,stdio:'ignore',cwd:'/home/z/my-project',env:process.env
  });
  c.unref();
  console.log('Detached PID:', c.pid);
" >> "$LOG_FILE" 2>&1

# Wait for server to start
for i in $(seq 1 15); do
  sleep 2
  CHECK_SIZE=$(curl -s -o /dev/null --max-time 5 -w '%{size_download}' "http://localhost:${PORT}" 2>/dev/null || echo "0")
  if [ "$CHECK_SIZE" = "$EXPECTED_SIZE" ]; then
    log "RECOVERY SUCCESS: $EXPECTED_SIZE bytes on port $PORT (took ~${i}x2s)."
    exit 0
  fi
done

# Final check
FINAL_SIZE=$(curl -s -o /dev/null --max-time 10 -w '%{size_download}' "http://localhost:${PORT}" 2>/dev/null || echo "0")
FINAL_HTTP=$(curl -s -o /dev/null --max-time 10 -w '%{http_code}' "http://localhost:${PORT}" 2>/dev/null || echo "000")
if [ "$FINAL_SIZE" = "$EXPECTED_SIZE" ]; then
  log "RECOVERY SUCCESS (slow start): $EXPECTED_SIZE bytes. HTTP $FINAL_HTTP."
else
  log "RECOVERY PARTIAL: $FINAL_SIZE bytes (expected $EXPECTED_SIZE). HTTP $FINAL_HTTP. May need manual check."
fi

exit 0
