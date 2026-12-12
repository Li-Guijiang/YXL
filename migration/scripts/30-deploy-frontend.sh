#!/usr/bin/env bash
set -uo pipefail
APP=/www/wwwroot/yxl/Kirameku
TS=$(date +%m%d%H%M%S)
cd "$APP" || exit 1

echo "=== backup current .next ==="
if [ -d .next ]; then cp -a .next ".next.prev-$TS" && echo "backup -> .next.prev-$TS ($(cat .next/BUILD_ID 2>/dev/null))"; fi
ls -dt .next.prev-* 2>/dev/null | tail -n +3 | xargs -r rm -rf

echo "=== extract new build ==="
rm -rf .next && mkdir -p .next
if ! tar xzf /root/next-photowall-v2.tgz -C .next; then
  echo "EXTRACT FAILED, restoring previous build"
  rm -rf .next
  cp -a ".next.prev-$TS" .next
  pm2 restart yxl-frontend >/dev/null 2>&1
  exit 1
fi
echo "BUILD_ID=$(cat .next/BUILD_ID)"

echo "=== restart frontend ==="
pm2 restart yxl-frontend >/dev/null 2>&1
sleep 8
pm2 list --no-color 2>/dev/null | grep yxl-frontend

echo "=== routes ==="
for p in /yxl /yxl/photowall /yxl/academy /yxl/music /yxl/messages; do
  printf "%-18s %s\n" "$p" "$(curl -s -o /dev/null -k -m 20 -H 'Host: liguijiang.com' -w '%{http_code}' "https://127.0.0.1$p")"
done

echo "=== html headers ==="
curl -s -k -D - -o /dev/null -H 'Host: liguijiang.com' https://127.0.0.1/yxl/photowall | grep -iE "HTTP/|cache-control|content-type"

echo "=== html content markers ==="
HTML=$(curl -s -k -H 'Host: liguijiang.com' https://127.0.0.1/yxl/photowall)
for k in "照片墙" "添加照片"; do echo "$k: $(echo "$HTML" | grep -c "$k")"; done
echo "html bytes: $(echo -n "$HTML" | wc -c)"

echo "=== thumbnails ==="
for u in \
  "/yxl/uploads/photo_bac3a49aec3042c5a124806309ff2e67_t.webp" \
  "/yxl/uploads/photo_402d4817580d44bbb773a4ef5fc19ccc_t.webp" \
  "/yxl/images/yxl/yxl-02_t.webp"; do
  curl -s -o /dev/null -w "%-58s %{http_code} %{size_download}B\n" -k -H 'Host: liguijiang.com' "https://127.0.0.1$u"
done
echo "=== DONE ==="
