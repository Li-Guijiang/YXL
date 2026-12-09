#!/usr/bin/env bash
set -uo pipefail
APP=/www/wwwroot/yxl/Kirameku
LOG=/www/wwwroot/yxl/build-academy2.log
cd "$APP" || exit 1

restore_services() {
  echo "=== restore services ==="
  systemctl start mysqld >/dev/null 2>&1 || true
  systemctl start nginx >/dev/null 2>&1 || /etc/init.d/nginx start >/dev/null 2>&1 || true
  sleep 3
  pm2 start yxl-backend >/dev/null 2>&1 || pm2 restart yxl-backend >/dev/null 2>&1 || true
  pm2 restart yxl-frontend >/dev/null 2>&1 || pm2 start yxl-frontend >/dev/null 2>&1 || true
  pm2 restart yxl-wish >/dev/null 2>&1 || pm2 start yxl-wish >/dev/null 2>&1 || true
  sleep 8
  pm2 list --no-color 2>/dev/null | grep -E "yxl-" | head -5
  for p in /yxl /yxl/academy /yxl/music; do
    printf "%-16s %s\n" "$p" "$(curl -s -o /dev/null -k -m 20 -H 'Host: liguijiang.com' -w '%{http_code}' "https://127.0.0.1$p")"
  done
  free -m | head -2
}
trap restore_services EXIT

echo "=== 0. keep good build as fallback ==="
rm -rf .next.bak-good
cp -a .next .next.bak-good && echo "fallback -> .next.bak-good ($(cat .next.bak-good/BUILD_ID 2>/dev/null))"
rm -rf .next.bak-113213 .next.bak-230345
# 只保留一个最新旧备份
ls -d .next.bak-2* 2>/dev/null | sort | head -n -1 | xargs -r rm -rf
ls -d .next* 2>/dev/null

echo "=== 1. stop everything possible ==="
pm2 stop yxl-frontend yxl-backend yxl-wish >/dev/null 2>&1 && echo "  pm2 apps stopped"
systemctl stop mysqld >/dev/null 2>&1 && echo "  mysql stopped"
systemctl stop nginx >/dev/null 2>&1 || /etc/init.d/nginx stop >/dev/null 2>&1 || true
echo "  nginx stopped"
systemctl stop aegis 2>/dev/null && echo "  aegis stopped"
systemctl list-units --type=service --no-pager 2>/dev/null | grep -iE "aegis|aliyun" | head -5
sleep 3
sync; echo 3 > /proc/sys/vm/drop_caches 2>/dev/null
free -m | head -2

build_once() {
  local heap="$1"
  rm -rf .next
  export NODE_OPTIONS="--max-old-space-size=$heap" NEXT_TELEMETRY_DISABLED=1
  echo "--- build attempt heap=$heap ---"
  ./node_modules/.bin/next build > "$LOG" 2>&1
  local rc=$?
  echo "BUILD_RC=$rc heap=$heap"
  [ -f .next/BUILD_ID ] && echo "BUILD_ID=$(cat .next/BUILD_ID)"
  return $rc
}

echo "=== 2. build attempt 1 (heap 560) ==="
if ! build_once 560; then
  echo "=== attempt 1 failed, dropping caches and retrying (heap 460) ==="
  sync; echo 3 > /proc/sys/vm/drop_caches 2>/dev/null
  sleep 5
  echo "=== 2b. build attempt 2 (heap 460) ==="
  if ! build_once 460; then
    echo "=== BOTH ATTEMPTS FAILED ==="
    grep -E "Failed to compile|Error|error" "$LOG" | head -10
    echo "=== restoring fallback build ==="
    rm -rf .next
    cp -a .next.bak-good .next
    echo "RESTORED BUILD_ID=$(cat .next/BUILD_ID 2>/dev/null)"
    exit 1
  fi
fi

grep -E "Compiled successfully|Failed to compile|Generating static pages" "$LOG" | tail -3
tail -8 "$LOG"
echo "=== BUILD OK: $(cat .next/BUILD_ID) ==="
exit 0
