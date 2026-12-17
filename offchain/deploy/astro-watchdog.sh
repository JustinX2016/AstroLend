#!/usr/bin/env bash
set -uo pipefail

LOG_FILE="/var/log/astro-watchdog.log"
STATE_DIR="/run/astro-watchdog"
LOCK_FILE="$STATE_DIR/watchdog.lock"
COOLDOWN_SEC=90
WEBHOOK_ENV="/etc/astrolend/watchdog.env"

mkdir -p "$STATE_DIR"
touch "$LOG_FILE"

exec 9>"$LOCK_FILE"
if ! flock -n 9; then
  exit 0
fi

ASTRO_WATCHDOG_WEBHOOK_URL=""
if [ -f "$WEBHOOK_ENV" ] && [ ! -L "$WEBHOOK_ENV" ]; then
  owner="$(stat -c '%u:%g' "$WEBHOOK_ENV" 2>/dev/null || echo '')"
  perms="$(stat -c '%a' "$WEBHOOK_ENV" 2>/dev/null || echo '')"
  if [ "$owner" = "0:0" ] && { [ "$perms" = "600" ] || [ "$perms" = "400" ]; }; then
    ASTRO_WATCHDOG_WEBHOOK_URL="$(grep -E '^ASTRO_WATCHDOG_WEBHOOK_URL=' "$WEBHOOK_ENV" | tail -n1 | cut -d= -f2- | tr -d '"'\''\r')"
  fi
fi

log_msg() {
  local line
  line="$(date -u '+%Y-%m-%dT%H:%M:%SZ') $*"
  echo "$line"
  echo "$line" >> "$LOG_FILE"
}

json_escape() {
  local s="$1"
  s="${s//\\/\\\\}"
  s="${s//\"/\\\"}"
  s="${s//$'\n'/ }"
  s="${s//$'\r'/ }"
  printf '%s' "$s"
}

notify_webhook() {
  local text
  text="$(json_escape "[AstroWatchdog] $1")"
  if [ -n "${ASTRO_WATCHDOG_WEBHOOK_URL:-}" ]; then
    curl -fsS -m 5 -H "Content-Type: application/json" \
      -d "{\"content\":\"$text\",\"text\":\"$text\"}" \
      "$ASTRO_WATCHDOG_WEBHOOK_URL" >/dev/null 2>&1 || true
  fi
}

restart_with_cooldown() {
  local unit="$1"
  local reason="$2"
  local ts_file="$STATE_DIR/${unit}.ts"
  local now
  now="$(date +%s)"

  if [ -f "$ts_file" ]; then
    local last
    last="$(cat "$ts_file" 2>/dev/null || echo 0)"
    if [ $((now - last)) -lt "$COOLDOWN_SEC" ]; then
      log_msg "[SKIP] $unit ($reason) within ${COOLDOWN_SEC}s cooldown"
      return 0
    fi
  fi

  echo "$now" > "$ts_file"
  log_msg "[RECOVER] Restarting $unit (reason=$reason)"
  if timeout 30 systemctl restart "$unit"; then
    log_msg "[OK] Restarted $unit successfully"
    notify_webhook "Auto-restarted $unit ($reason)"
  else
    log_msg "[ERR] Failed to restart $unit"
    notify_webhook "CRITICAL: Failed to restart $unit ($reason)"
  fi
}

check_http_service() {
  local unit="$1"
  local url="$2"
  local expected="$3"

  if ! systemctl is-active --quiet "$unit"; then
    restart_with_cooldown "$unit" "systemd_inactive"
    return
  fi

  local body
  if ! body="$(curl -fsS -m 5 "$url" 2>/dev/null)"; then
    restart_with_cooldown "$unit" "http_unreachable:$url"
    return
  fi

  if [ -n "$expected" ] && ! echo "$body" | grep -q "$expected"; then
    restart_with_cooldown "$unit" "unhealthy_payload:$url"
    return
  fi
}

check_systemd_unit() {
  local unit="$1"
  if ! systemctl is-active --quiet "$unit"; then
    restart_with_cooldown "$unit" "unit_inactive"
  fi
}

check_http_service "astrooracle-api.service"   "http://127.0.0.1:8791/api/pull/v1/prices" '"quorum_met":true'
check_http_service "ausd-keeper.service"       "http://127.0.0.1:8191/health" '"status":"ok"'
check_http_service "ausd-indexer.service"      "http://127.0.0.1:8192/health" '"status":"ok"'
check_http_service "ausd-solvency.service"     "http://127.0.0.1:8193/health" '"status":"ok"'
check_http_service "astrolend-keeper.service"  "http://127.0.0.1:8194/health" '"status":"ok"'
check_http_service "astrolend-indexer.service" "http://127.0.0.1:8195/health" '"status":"ok"'
check_http_service "astrolend-solvency.service" "http://127.0.0.1:8196/healthz" '"status":"ok"'

check_systemd_unit "astrooracle-keeper.service"
check_systemd_unit "astrooracle-relayer.timer"
check_systemd_unit "astroperp-indexer.service"
check_systemd_unit "astroperp-keeper.service"
check_systemd_unit "astroperp-rfq-quoter.service"

# Keep watchdog log bounded by bytes (>2MB -> keep last 1000 lines)
if [ "$(wc -c < "$LOG_FILE" 2>/dev/null || echo 0)" -gt 2097152 ] || [ "$(wc -l < "$LOG_FILE" 2>/dev/null || echo 0)" -gt 2500 ]; then
  tail -n 1000 "$LOG_FILE" > "${LOG_FILE}.tmp" && mv "${LOG_FILE}.tmp" "$LOG_FILE"
fi
