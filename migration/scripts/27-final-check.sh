#!/usr/bin/env bash
echo "=== BUILD_ID ==="
cat /www/wwwroot/yxl/Kirameku/.next/BUILD_ID
echo
echo "=== PM2 ==="
pm2 list --no-color 2>/dev/null | grep -E "yxl-" | awk '{print $2, $4, $12}'
echo
echo "=== ROUTES ==="
FAIL=0
for p in /yxl /yxl/academy /yxl/posts /yxl/moments /yxl/messages /yxl/timeline /yxl/photowall /yxl/projects /yxl/bookmark /yxl/friends /yxl/music /yxl/novel /yxl/about /yxl/feed /yxl/api/health /yxl/api/music?id=17943739323 "/yxl/api/music?lrc=1842728629" /yxl/wish/ /yxl/wish/api/health /yxl/images/academy/cover.jpg /yxl/images/academy/01-hall.jpg; do
  c=$(curl -s -o /dev/null -k -m 25 -H 'Host: liguijiang.com' -w '%{http_code}' "https://127.0.0.1$p")
  [ "$c" = "200" ] || FAIL=$((FAIL+1))
  printf "%-42s %s\n" "$p" "$c"
done
echo "NON-200: $FAIL"
echo
echo "=== CSP check on /yxl/academy ==="
curl -s -k -m 20 -H 'Host: liguijiang.com' -D - -o /dev/null https://127.0.0.1/yxl/academy | grep -i "content-security-policy" | head -2
echo
echo "=== security headers on academy image ==="
curl -s -k -m 15 -H 'Host: liguijiang.com' -D - -o /dev/null https://127.0.0.1/yxl/images/academy/cover.jpg | grep -iE "HTTP/|cache-control|x-content-type"
echo
echo "=== resources ==="
free -m | head -2
df -h / | tail -1
du -sh /www/wwwroot/yxl/Kirameku/.next /www/wwwroot/yxl/Kirameku/public/images/academy 2>/dev/null
echo "=== site log errors (last 5) ==="
tail -5 /www/wwwlogs/liguijiang.com.error.log 2>/dev/null
