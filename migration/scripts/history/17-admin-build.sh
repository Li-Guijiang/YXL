#!/bin/bash
set -uo pipefail
cd /www/wwwroot/yxl/Kirameku-backend/admin

echo "=== 清理上次 npm 残留 ==="
rm -rf node_modules package-lock.json
printf 'dangerously-allow-all-builds=true\nnode-linker=hoisted\n' > .npmrc

echo "=== pnpm 安装 ==="
export NODE_OPTIONS=--max-old-space-size=1000
timeout 600 pnpm install --no-frozen-lockfile 2>&1 | tail -12
echo "安装结果：node_modules $([ -d node_modules ] && du -sh node_modules | cut -f1 || echo 缺失)"

echo "=== 构建 ==="
if [ -d node_modules ]; then
  timeout 480 pnpm build 2>&1 | tail -14
fi
if [ -d dist ]; then
  echo "dist：$(du -sh dist | cut -f1)"
  ls dist | head -5
else
  echo "dist 未生成"
fi
free -m | head -2
