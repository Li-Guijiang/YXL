#!/bin/bash
set -uo pipefail
APP=/www/wwwroot/yxl/Kirameku
cd "$APP"

echo "=== 1. 导航栏 Logo：梦境の空间 → YXL专属站点 ==="
python3 - <<'PY'
import io
p = "components/layout/Navbar.tsx"
s = io.open(p, encoding="utf-8").read()
s = s.replace("""                梦境""", """                YXL""")
s = s.replace("""                の""", """                专属""")
s = s.replace("""                空间""", """                站点""")
io.open(p, "w", encoding="utf-8").write(s)
print("Navbar 已更新")
PY

echo "=== 2. 欢迎页标题：IT联邦理事会 → 杨小丽 · 专属站点 ==="
sed -i 's#IT联邦理事会#杨小丽 · 专属站点#' components/layout/WelcomeScreen.tsx

echo "=== 3. 首页改为动态渲染，避免计数过期 ==="
if ! grep -q 'export const dynamic = "force-dynamic"' app/page.tsx; then
  printf '\nexport const dynamic = "force-dynamic";\n' >> app/page.tsx
  echo "已追加 force-dynamic"
fi

echo "=== 4. 残留检查 ==="
grep -rn "梦境\|联邦\|李贵江" app components --include=*.tsx | head -5 || echo "无残留"

echo "=== 5. 为构建腾出内存 ==="
pm2 stop dream-backend >/dev/null 2>&1 && echo "backend 暂停"
systemctl stop mysqld 2>/dev/null && echo "mysql 暂停"
sleep 3; free -m | head -2

echo "=== 6. 重新构建 ==="
export NODE_OPTIONS=--max-old-space-size=1400 NEXT_TELEMETRY_DISABLED=1
rm -rf .next
nohup ./node_modules/.bin/next build > /www/wwwroot/yxl/build2.log 2>&1 &
echo "PID $!"
