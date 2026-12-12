#!/usr/bin/env bash
set -uo pipefail
CONF=/www/server/panel/vhost/nginx/liguijiang.com.conf
echo "=== backup nginx ==="
cp -a "$CONF" "${CONF}.bak-sw-$(date +%H%M%S)"
echo "=== patch: /sw.js no-cache + Clear-Site-Data ==="
python3 - <<'PY'
import io
p = "/www/server/panel/vhost/nginx/liguijiang.com.conf"
s = io.open(p, encoding="utf-8").read()
if "location = /sw.js" not in s:
    marker = "    # ---- YXL 专属站点"
    block = '''    # 缓存自毁 Service Worker：必须实时更新 + 清掉历史 HTTP 缓存
    location = /sw.js {
        root /www/wwwroot/liguijiang.com/web;
        add_header Cache-Control "no-cache, no-store, must-revalidate" always;
        add_header Clear-Site-Data '"cache"' always;
        add_header X-Content-Type-Options nosniff always;
        try_files $uri =404;
    }

'''
    s = s.replace(marker, block + marker, 1)
    io.open(p, "w", encoding="utf-8", newline="\n").write(s)
    print("nginx patched")
else:
    print("nginx already patched")
PY
grep -n -A 8 "location = /sw.js" "$CONF"
echo "=== test + reload ==="
if nginx -t 2>&1 | tail -2; then
  nginx -s reload && echo RELOADED
else
  echo "NGINX TEST FAILED"
  cp -a "$(ls -t ${CONF}.bak-sw-* | head -1)" "$CONF"
fi
