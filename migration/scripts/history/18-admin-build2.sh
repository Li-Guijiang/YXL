#!/bin/bash
set -uo pipefail
cd /www/wwwroot/yxl/Kirameku-backend/admin

echo "=== 1. 修正 npm 源 ==="
for f in /root/.npmrc /www/wwwroot/yxl/Kirameku-backend/admin/.npmrc; do
  sed -i 's#^registry=.*#registry=https://registry.npmmirror.com#' "$f"
done
grep '^registry' /root/.npmrc
curl -s -o /dev/null -m 10 -w "源连通性:%{http_code}\n" https://registry.npmmirror.com/vue

echo "=== 2. 重新安装依赖 ==="
rm -rf node_modules
export NODE_OPTIONS=--max-old-space-size=1000
timeout 900 pnpm install --no-frozen-lockfile 2>&1 | tail -8
echo "node_modules: $([ -d node_modules ] && du -sh node_modules | cut -f1 || echo 缺失)"

echo "=== 3. 构建（限制堆内存，避免 OOM）==="
if [ -d node_modules ]; then
  export NODE_OPTIONS=--max-old-space-size=1200
  timeout 600 npx rimraf dist 2>&1 | tail -1
  timeout 600 npx vite build 2>&1 | tail -16
fi
if [ -d dist ]; then
  echo "dist: $(du -sh dist | cut -f1)"
  ls dist | head -5
else
  echo "dist 未生成"
fi
free -m | head -2
