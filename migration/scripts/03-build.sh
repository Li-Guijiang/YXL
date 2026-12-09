#!/bin/bash
set -uo pipefail
APP=/www/wwwroot/yxl/Kirameku
LOG=/www/wwwroot/yxl/build4.log

echo "=== 1. 停止全部应用进程，避免与构建争内存 ==="
pm2 stop yxl-frontend >/dev/null 2>&1 && echo "  frontend 已停"
pm2 stop yxl-backend >/dev/null 2>&1 && echo "  backend 已停"
systemctl stop mysqld 2>/dev/null && echo "  mysql 已停"
pkill -f "next build" 2>/dev/null; sleep 2
free -m | head -2

echo "=== 2. 前台构建（完成后再启服务）==="
cd "$APP"
export NODE_OPTIONS=--max-old-space-size=1400 NEXT_TELEMETRY_DISABLED=1
rm -rf .next
./node_modules/.bin/next build > "$LOG" 2>&1
RC=$?
echo "构建退出码：$RC"
grep -E "Compiled successfully|Failed to compile|Creating an optimized" "$LOG" | tail -3

if [ ! -f "$APP/.next/BUILD_ID" ]; then
  echo "构建未产出 BUILD_ID，保持服务停止状态以便排查"
  tail -20 "$LOG"
  exit 1
fi
echo "BUILD_ID=$(cat "$APP/.next/BUILD_ID")"

echo "=== 3. 恢复服务 ==="
systemctl start mysqld && echo "  mysql 已启动"
sleep 4
pm2 start yxl-backend >/dev/null 2>&1 && echo "  backend 已启动"
pm2 restart yxl-frontend >/dev/null 2>&1 && echo "  frontend 已启动"
sleep 12
curl -s -m 6 http://127.0.0.1:8000/api/health; echo
ss -lntp | grep -c 3001
curl -s -o /dev/null -k -m 15 -H "Host: liguijiang.com" -w "首页:%{http_code}\n" https://127.0.0.1/yxl
for p in /yxl/posts /yxl/moments /yxl/photowall /yxl/about /yxl/timeline; do
  printf "%-16s %s\n" "$p" $(curl -s -o /dev/null -k -m 15 -H "Host: liguijiang.com" -w "%{http_code}" "https://127.0.0.1$p")
done
free -m | head -2
