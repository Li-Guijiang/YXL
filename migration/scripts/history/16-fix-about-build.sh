#!/bin/bash
set -uo pipefail
APP=/www/wwwroot/yxl/Kirameku

echo "=== 1. 精确删除关于页微信群区块 ==="
cd "$APP"
python3 - <<'PY'
import io
p = "app/about/page.tsx"
s = io.open(p, encoding="utf-8").read()
marker = "            {/* 微信群二维码 */}"
tail = "          </div>\n        </div>\n      </div>\n    </FadeIn>"
i = s.find(marker)
if i == -1:
    print("未找到区块"); raise SystemExit(0)
j = s.find(tail, i)
if j == -1:
    print("未找到收尾锚点"); raise SystemExit(0)
s2 = s[:i] + s[j:]
io.open(p, "w", encoding="utf-8").write(s2)
print("已删除 %d 字符" % (j - i))
PY
echo "--- 结构确认 ---"
sed -n '150,170p' app/about/page.tsx
echo "--- 群模块残留 ---"
grep -rn "微信群\|wechat-group" app components 2>/dev/null | head -3 || echo "  无"

echo "=== 2. 重建前端 ==="
pm2 stop yxl-frontend >/dev/null 2>&1
pm2 stop yxl-backend >/dev/null 2>&1
systemctl stop mysqld 2>/dev/null
sleep 3; free -m | head -2
export NODE_OPTIONS=--max-old-space-size=1400 NEXT_TELEMETRY_DISABLED=1
rm -rf .next
./node_modules/.bin/next build > /www/wwwroot/yxl/build6.log 2>&1
echo "退出码 $?"
grep -E "Compiled successfully|Failed to compile|Parsing ecmascript" /www/wwwroot/yxl/build6.log | tail -3
if [ ! -f .next/BUILD_ID ]; then
  echo "构建失败，保持停服"
  tail -18 /www/wwwroot/yxl/build6.log
  exit 1
fi
echo "BUILD_ID=$(cat .next/BUILD_ID)"

echo "=== 3. 恢复服务 ==="
systemctl start mysqld; sleep 4
pm2 start yxl-backend >/dev/null 2>&1
pm2 restart yxl-frontend >/dev/null 2>&1
sleep 12
curl -s -m 6 http://127.0.0.1:8000/api/health; echo
for p in /yxl /yxl/about /yxl/music /yxl/messages; do
  printf "  %-14s %s\n" "$p" $(curl -s -o /dev/null -k -m 20 -H "Host: liguijiang.com" -w "%{http_code}" "https://127.0.0.1$p")
done
