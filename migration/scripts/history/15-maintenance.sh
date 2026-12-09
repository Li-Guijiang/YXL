#!/bin/bash
set -uo pipefail
APP=/www/wwwroot/yxl/Kirameku
BE=/www/wwwroot/yxl/Kirameku-backend

echo "=== 0. 停止服务，腾出内存 ==="
pm2 stop yxl-frontend >/dev/null 2>&1 && echo "  frontend 停"
pm2 stop yxl-backend  >/dev/null 2>&1 && echo "  backend 停"
systemctl stop mysqld 2>/dev/null && echo "  mysql 停"
sleep 3; free -m | head -2

echo "=== 1. 构建管理后台（Vue3 + Element Plus）==="
cd "$BE/admin"
sed -n '/"scripts"/,/}/p' package.json
if [ ! -d node_modules ]; then
  echo "  安装依赖（限时 480 秒）"
  timeout 480 npm install --no-audit --no-fund --loglevel=error 2>&1 | tail -6
fi
if [ -d node_modules ]; then
  echo "  执行构建（限时 420 秒）"
  export NODE_OPTIONS=--max-old-space-size=1200
  timeout 420 npm run build 2>&1 | tail -12
  if [ -d dist ]; then
    echo "  dist 产物：$(du -sh dist | cut -f1) $(ls dist | head -3 | tr '\n' ' ')"
  else
    echo "  dist 未生成"
  fi
else
  echo "  依赖安装失败，跳过管理后台"
fi

echo "=== 2. 重建前端 ==="
cd "$APP"
export NODE_OPTIONS=--max-old-space-size=1400 NEXT_TELEMETRY_DISABLED=1
rm -rf .next
./node_modules/.bin/next build > /www/wwwroot/yxl/build5.log 2>&1
echo "  构建退出码：$?"
grep -E "Compiled successfully|Failed to compile" /www/wwwroot/yxl/build5.log | tail -2
if [ ! -f .next/BUILD_ID ]; then
  echo "  未产出 BUILD_ID"
  tail -15 /www/wwwroot/yxl/build5.log
  exit 1
fi
echo "  BUILD_ID=$(cat .next/BUILD_ID)"

echo "=== 3. 恢复服务 ==="
systemctl start mysqld && echo "  mysql 启动"
sleep 4
pm2 start yxl-backend >/dev/null 2>&1 || pm2 restart yxl-backend >/dev/null 2>&1
pm2 restart yxl-frontend >/dev/null 2>&1
sleep 12
curl -s -m 6 http://127.0.0.1:8000/api/health; echo
for p in /yxl /yxl/about /yxl/music /yxl/messages; do
  printf "  %-14s %s\n" "$p" $(curl -s -o /dev/null -k -m 20 -H "Host: liguijiang.com" -w "%{http_code}" "https://127.0.0.1$p")
done
printf "  %-14s %s\n" "/yxl/admin/" $(curl -s -o /dev/null -k -m 15 -H "Host: liguijiang.com" -w "%{http_code}" "https://127.0.0.1/yxl/admin/")
free -m | head -2
