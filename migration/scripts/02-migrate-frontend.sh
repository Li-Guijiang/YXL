#!/bin/bash
set -euo pipefail

SRC=/www/wwwroot/dream/Dream-Space/Kirameku
DST=/www/wwwroot/yxl/Kirameku
PATCH=/root/patch

echo "=== 1. 复制前端源码（保留 node_modules，跳过旧构建产物）==="
mkdir -p "$(dirname "$DST")"
if [ -d "$DST" ]; then
  echo "目标已存在，先归档"
  mv "$DST" "/www/wwwroot/yxl/Kirameku.bak.$(date +%s)"
fi
cp -a "$SRC" "$DST"
rm -rf "$DST/.next" "$DST/.git"
echo "复制完成：$(du -sh "$DST" | cut -f1)"

cd "$DST"

echo "=== 2. 写入子路径配置与品牌配置 ==="
cp "$PATCH/next.config.yxl.ts" next.config.ts
cp "$PATCH/siteConfig.yxl.ts" siteConfig.ts

echo "=== 3. 修正硬编码根路径（补 /yxl 前缀）==="
# 字符串型 href/src 指向站内根路径的，统一加前缀
grep -rl 'href="/"' app components 2>/dev/null | while read -r f; do
  sed -i 's#href="/"#href="/yxl/"#g' "$f"; echo "  href=/ → $f"
done
grep -rl 'href="/posts"' app components 2>/dev/null | while read -r f; do
  sed -i 's#href="/posts"#href="/yxl/posts"#g' "$f"; echo "  href=/posts → $f"
done
grep -rl 'src="/images/' app components 2>/dev/null | while read -r f; do
  sed -i 's#src="/images/#src="/yxl/images/#g' "$f"; echo "  src=/images → $f"
done

echo "=== 4. 替换项目数据与彩蛋文案中的旧品牌 ==="
if [ -f app/projects/projectsData.ts ]; then
  sed -i 's#Dream-Space 梦境空间#YXL 专属站点#g; s#全栈创意社区 / 个人博客系统 — 记录技术、生活与随想的梦境空间#为杨小丽长期维护的专属纪念站点，记录成长碎片与备赛日常#g; s#https://github.com/Li-Guijiang/Dream-Space#https://github.com/Li-Guijiang/YXL#g' app/projects/projectsData.ts
fi
sed -i 's#连续点击 Logo 7 次触发 · 梦境空间#连续点击 Logo 7 次触发 · YXL#' components/layout/Navbar.tsx 2>/dev/null || true

echo "=== 5. 确认已无旧品牌残留 ==="
grep -rn "李贵江\|梦境空间\|dream-space.vip" app components siteConfig.ts next.config.ts 2>/dev/null | head -10 || echo "无残留"

echo "=== 6. 清理旧构建产物 ==="
rm -rf .next

echo "=== 7. 启动构建（后台）==="
export NODE_OPTIONS="--max-old-space-size=1536"
nohup pnpm build > /www/wwwroot/yxl/build.log 2>&1 &
echo "构建 PID：$!"
echo "日志：/www/wwwroot/yxl/build.log"
