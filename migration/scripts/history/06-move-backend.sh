#!/bin/bash
set -uo pipefail
OLD=/www/wwwroot/dream/Dream-Space
NEW=/www/wwwroot/yxl

echo "=== 1. 复制后端与虚拟环境 ==="
mkdir -p "$NEW"
cp -a "$OLD/Kirameku-backend" "$NEW/Kirameku-backend"
cp -a "$OLD/venv" "$NEW/venv"
echo "后端：$(du -sh "$NEW/Kirameku-backend" | cut -f1)  venv：$(du -sh "$NEW/venv" | cut -f1)"

echo "=== 2. 修正 venv 内的绝对路径 ==="
grep -rl "$OLD/venv" "$NEW/venv/bin" 2>/dev/null | while read -r f; do
  sed -i "s#$OLD/venv#$NEW/venv#g" "$f"
done
head -1 "$NEW/venv/bin/uvicorn"
"$NEW/venv/bin/uvicorn" --version 2>&1 | head -1
"$NEW/venv/bin/python3" -c "import fastapi, sqlmodel, pymysql; print('依赖导入正常', fastapi.__version__)" 2>&1 | tail -1

echo "=== 3. 切换 pm2 后端进程 ==="
pm2 delete dream-backend >/dev/null 2>&1 || true
cd "$NEW/Kirameku-backend"
pm2 start "$NEW/venv/bin/uvicorn" --name yxl-backend -- app.main:app --host 0.0.0.0 --port 8000 >/dev/null 2>&1
sleep 12
pm2 list | grep -E "yxl-backend|yxl-frontend" | awk '{print $2, $10, $12}'
echo "--- API 自检 ---"
curl -s -m 8 http://127.0.0.1:8000/api/health; echo
curl -s -m 8 -o /dev/null -w "posts:%{http_code}\n" "http://127.0.0.1:8000/api/posts?size=1"
curl -s -m 10 -k -H "Host: liguijiang.com" -o /dev/null -w "yxl:%{http_code}\n" https://127.0.0.1/yxl
curl -s -m 10 -k -H "Host: liguijiang.com" -o /dev/null -w "yxl-posts:%{http_code}\n" https://127.0.0.1/yxl/posts
