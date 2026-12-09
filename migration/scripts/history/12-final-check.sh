#!/bin/bash
echo "=== 全路由验收 ==="
FAIL=0
for p in /yxl /yxl/posts /yxl/posts/yxl-route /yxl/posts/birthday-2026 /yxl/moments /yxl/photowall /yxl/about /yxl/messages /yxl/timeline /yxl/projects /yxl/bookmark /yxl/friends /yxl/music /yxl/novel /yxl/feed /yxl/api/health /yxl/wish/ /yxl/wish/api/health; do
  c=$(curl -s -o /dev/null -k -m 20 -H "Host: liguijiang.com" -w "%{http_code}" "https://127.0.0.1$p")
  [ "$c" = "200" ] || FAIL=$((FAIL+1))
  printf "%-32s %s\n" "$p" "$c"
done
echo "非 200 数量：$FAIL"

echo "=== 旧域名 301 ==="
curl -s -o /dev/null -k -m 10 -H "Host: dream-space.vip" -w "%{http_code} → %{redirect_url}\n" https://127.0.0.1/posts/abc

echo "=== 资源抽查 ==="
for p in /yxl/images/yxl/yxl-01.jpg /yxl/images/yxl-avatar.jpg /yxl/wish/images/yxl-05.jpg; do
  printf "%-34s %s\n" "$p" $(curl -s -o /dev/null -k -m 10 -H "Host: liguijiang.com" -w "%{http_code}" "https://127.0.0.1$p")
done

echo "=== 进程持久化 ==="
pm2 save >/dev/null 2>&1 && echo "pm2 进程表已保存"
pm2 list 2>/dev/null | grep -E "yxl-" | awk '{print $2, $4, $12}'

echo "=== 资源占用 ==="
df -h / | tail -1
free -m | head -2
echo "=== 目录体积 ==="
du -sh /www/wwwroot/yxl /www/wwwroot/yxl/* /www/backup 2>/dev/null | head -8
