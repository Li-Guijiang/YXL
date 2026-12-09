#!/bin/bash
set -uo pipefail
FE=/www/wwwroot/yxl/Kirameku
cd "$FE"

echo "=== 1. 全局补齐 /images 前缀 ==="
grep -rl '"/images/' app components --include=*.tsx --include=*.ts 2>/dev/null | while read -r f; do
  sed -i 's#"/images/#"/yxl/images/#g' "$f"; echo "  $f"
done
echo "--- 残留 ---"
grep -rn '"/images/' app components --include=*.tsx --include=*.ts 2>/dev/null | head -3 || echo "  已清零"

echo "=== 2. 缺失图片兜底 ==="
if [ ! -f public/images/default-cover.jpg ]; then
  cp public/images/yxl/yxl-03.jpg public/images/default-cover.jpg && echo "  生成 default-cover.jpg"
fi
if [ ! -f public/images/projects/haxatom.webp ]; then
  sed -i 's#/yxl/images/projects/haxatom.webp#/yxl/images/yxl/yxl-05.jpg#g' app/projects/projectsData.ts && echo "  项目封面改为已有照片"
fi
if [ ! -f public/images/photo-wall.jpg ]; then
  cp public/images/yxl/yxl-06.jpg public/images/photo-wall.jpg && echo "  生成 photo-wall.jpg"
fi

echo "=== 3. 留言页：去掉 GitHub 登录横幅、调整副标题 ==="
python3 - <<'PY'
import io
p = "/www/wwwroot/yxl/Kirameku/app/messages/page.tsx"
s = io.open(p, encoding="utf-8").read()
s = s.replace("登录 GitHub，留下你的足迹", "写下你的一句话，留在这里")

start_marker = "      {/* 登录/用户信息 */}"
end_marker = "      {/* 输入框 */}"
i = s.find(start_marker)
j = s.find(end_marker)
if i != -1 and j != -1 and j > i:
    s = s[:i] + s[j:]
    io.open(p, "w", encoding="utf-8").write(s)
    print("  已移除登录横幅（%d 字符）" % (j - i))
else:
    io.open(p, "w", encoding="utf-8").write(s)
    print("  未找到横幅区间，仅改副标题")
PY

echo "=== 4. 重建前端 ==="
pm2 stop yxl-frontend >/dev/null 2>&1
pm2 stop yxl-backend  >/dev/null 2>&1
systemctl stop mysqld 2>/dev/null
sleep 3
export NODE_OPTIONS=--max-old-space-size=1400 NEXT_TELEMETRY_DISABLED=1
rm -rf .next
./node_modules/.bin/next build > /www/wwwroot/yxl/build8.log 2>&1
echo "  退出码 $?"
grep -E "Compiled successfully|Failed to compile" /www/wwwroot/yxl/build8.log | tail -2
if [ ! -f .next/BUILD_ID ]; then
  echo "  构建失败："
  tail -20 /www/wwwroot/yxl/build8.log
  systemctl start mysqld; sleep 3
  pm2 start yxl-backend >/dev/null 2>&1; pm2 restart yxl-frontend >/dev/null 2>&1
  exit 1
fi

echo "=== 5. 恢复服务并验收 ==="
systemctl start mysqld; sleep 4
pm2 start yxl-backend >/dev/null 2>&1
pm2 restart yxl-frontend >/dev/null 2>&1
sleep 12
for p in /yxl /yxl/messages /yxl/about /yxl/projects /yxl/music /yxl/admin/; do
  printf "  %-16s %s\n" "$p" $(curl -s -o /dev/null -k -m 20 -H "Host: liguijiang.com" -w "%{http_code}" "https://127.0.0.1$p")
done
curl -s -m 6 http://127.0.0.1:8000/api/health; echo
