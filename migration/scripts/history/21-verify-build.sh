#!/bin/bash
set -uo pipefail
APP=/www/wwwroot/yxl/Kirameku

echo "=== 1. 重启后端并测试游客留言 ==="
pm2 restart yxl-backend >/dev/null 2>&1
sleep 10
curl -s -m 8 http://127.0.0.1:8000/api/health; echo
curl -s -m 10 -X POST http://127.0.0.1:8000/api/messages \
  -H "Content-Type: application/json" \
  -d '{"nickname":"路过的访客","content":"来自游客接口的测试留言"}' | head -c 300
echo
echo "--- 列表回读 ---"
curl -s -m 10 "http://127.0.0.1:8000/api/messages?page=1&size=3" | head -c 300
echo

echo "=== 2. 重建前端 ==="
pm2 stop yxl-frontend >/dev/null 2>&1
pm2 stop yxl-backend >/dev/null 2>&1
systemctl stop mysqld 2>/dev/null
sleep 3; free -m | head -2
cd "$APP"
export NODE_OPTIONS=--max-old-space-size=1400 NEXT_TELEMETRY_DISABLED=1
rm -rf .next
./node_modules/.bin/next build > /www/wwwroot/yxl/build7.log 2>&1
echo "退出码 $?"
grep -E "Compiled successfully|Failed to compile|Type error" /www/wwwroot/yxl/build7.log | tail -3
if [ ! -f .next/BUILD_ID ]; then
  echo "构建失败"
  tail -20 /www/wwwroot/yxl/build7.log
  systemctl start mysqld; sleep 3; pm2 start yxl-backend >/dev/null 2>&1; pm2 restart yxl-frontend >/dev/null 2>&1
  exit 1
fi

echo "=== 3. 恢复并验收 ==="
systemctl start mysqld; sleep 4
pm2 start yxl-backend >/dev/null 2>&1
pm2 restart yxl-frontend >/dev/null 2>&1
sleep 12
for p in /yxl /yxl/messages /yxl/music /yxl/about /yxl/admin/; do
  printf "  %-14s %s\n" "$p" $(curl -s -o /dev/null -k -m 20 -H "Host: liguijiang.com" -w "%{http_code}" "https://127.0.0.1$p")
done
echo "--- 经 nginx 的游客留言 ---"
curl -s -k -m 12 -H "Host: liguijiang.com" -H "Content-Type: application/json" \
  -d '{"nickname":"nginx 测试","content":"经反向代理的游客留言"}' \
  https://127.0.0.1/yxl/api/messages | head -c 240
echo
free -m | head -2
