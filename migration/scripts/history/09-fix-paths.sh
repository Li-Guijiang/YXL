#!/bin/bash
set -uo pipefail
cd /www/wwwroot/yxl/Kirameku

echo "=== 1. 还原 Next Link 的 href（basePath 由框架自动加，不能再手写）==="
sed -i 's#href="/yxl/"#href="/"#g' components/layout/Navbar.tsx app/garden/layout.tsx
sed -i 's#href="/yxl/posts"#href="/posts"#g' 'app/posts/[slug]/page.tsx'
grep -rn 'href="/yxl' app components --include=*.tsx | head -5 || echo "  已全部还原"

echo "=== 2. 给裸 /api 调用补上 /yxl 前缀（排除统一的 API 客户端）==="
grep -rl '"/api/\|`/api/' app components --include=*.tsx --include=*.ts 2>/dev/null | grep -v '^app/api/' | while read -r f; do
  before=$(grep -c '"/api/\|`/api/' "$f")
  sed -i 's#"\(/api/[^"]*\)"#"/yxl\1"#g; s#`\(/api/[^`]*\)`#`/yxl\1`#g' "$f"
  echo "  $f （$before 处）"
done

echo "=== 3. 校验修正结果 ==="
grep -rn '"/api/\|`/api/' app components --include=*.tsx --include=*.ts 2>/dev/null | grep -v '^app/api/' | head -5 || echo "  无遗漏"
grep -rn '/yxl/api/' components --include=*.tsx | head -8

echo "=== 4. 数据页面改为动态渲染，避免构建期快照过期 ==="
for f in app/posts/page.tsx app/moments/page.tsx app/photowall/page.tsx app/timeline/page.tsx app/messages/page.tsx app/projects/page.tsx app/bookmark/page.tsx app/friends/page.tsx app/music/page.tsx; do
  [ -f "$f" ] || continue
  grep -q 'force-dynamic' "$f" || { printf '\nexport const dynamic = "force-dynamic";\n' >> "$f"; echo "  + $f"; }
done

echo "=== 5. 为构建腾内存 ==="
pm2 stop yxl-backend >/dev/null 2>&1 && echo "  backend 暂停"
systemctl stop mysqld 2>/dev/null && echo "  mysql 暂停"
sleep 3
free -m | head -2

echo "=== 6. 重新构建 ==="
export NODE_OPTIONS=--max-old-space-size=1400 NEXT_TELEMETRY_DISABLED=1
rm -rf .next
nohup ./node_modules/.bin/next build > /www/wwwroot/yxl/build3.log 2>&1 &
echo "  PID $!"
