#!/usr/bin/env bash
set -uo pipefail
CONF=/www/server/panel/vhost/nginx/liguijiang.com.conf
PATCHED=/root/nginx-developer.conf
echo "=== backup ==="
cp -a "$CONF" "${CONF}.bak-dev-$(date +%Y%m%d%H%M%S)"
echo "=== install patched conf ==="
[ -f "$PATCHED" ] || { echo "MISSING"; exit 1; }
cp "$PATCHED" "$CONF"
if nginx -t 2>&1 | tail -2; then
  nginx -s reload && echo RELOADED
else
  echo "TEST FAILED, restoring"; cp -a $(ls -t ${CONF}.bak-dev-* | head -1) "$CONF"; nginx -t 2>&1 | tail -2; exit 1
fi
sleep 1
echo "=== verify ==="
curl -s -o /dev/null -w "avatar: %{http_code} %{size_download}B\n" -k -H 'Host: liguijiang.com' https://127.0.0.1/yxl/images/developer/avatar.jpg
curl -s -k -D - -o /dev/null -H 'Host: liguijiang.com' https://127.0.0.1/yxl/images/developer/avatar.jpg | grep -iE "HTTP/|content-type|cache-control|content-length"
