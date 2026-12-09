#!/bin/bash
# 修复 /yxl/api/music 与 /yxl/api/uapis 404：
# 这两个是 Next.js App Router 自有路由（app/api/music/route.ts、app/api/uapis/route.ts），
# 必须转发到 3001 且保留 /yxl 前缀；通用 location /yxl/api/ 会剥掉前缀转发到 FastAPI 8000。
set -euo pipefail
CONF=/www/server/panel/vhost/nginx/liguijiang.com.conf
mkdir -p /www/backup/yxl-nginx
cp "$CONF" "/www/backup/yxl-nginx/liguijiang.com.$(date +%Y%m%d-%H%M%S).conf"

python3 - <<'PY'
import io
p = "/www/server/panel/vhost/nginx/liguijiang.com.conf"
s = io.open(p, encoding="utf-8").read()
if "location /yxl/api/music" in s:
    print("  Next API location 已存在，跳过插入")
else:
    marker = "    location /yxl/api/ {"
    block = """    # Next.js 自有 API（音乐歌单、uapis）：由 3001 提供，保留 /yxl 前缀
    location /yxl/api/music {
        proxy_pass http://127.0.0.1:3001;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 120s;
    }

    location /yxl/api/uapis {
        proxy_pass http://127.0.0.1:3001;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 120s;
    }

"""
    if marker not in s:
        raise SystemExit("未找到 location /yxl/api/，中止")
    s = s.replace(marker, block + marker, 1)
    io.open(p, "w", encoding="utf-8").write(s)
    print("  已插入两个 Next API location")
PY

nginx -t
nginx -s reload
sleep 2

echo "=== 验收 ==="
curl -s -m 60 -k -H 'Host: liguijiang.com' -o /tmp/yxl-music.json \
  -w '  /yxl/api/music   HTTP %{http_code}  size=%{size_download}\n' \
  'https://127.0.0.1/yxl/api/music?id=17943739323'
head -c 220 /tmp/yxl-music.json; echo
curl -s -m 20 -k -H 'Host: liguijiang.com' -o /dev/null \
  -w '  /yxl/api/music/stream  HTTP %{http_code}\n' \
  'https://127.0.0.1/yxl/api/music/stream?id=1842728629'
curl -s -m 20 -k -H 'Host: liguijiang.com' -o /dev/null \
  -w '  /yxl/api/uapis       HTTP %{http_code}\n' \
  'https://127.0.0.1/yxl/api/uapis?type=json'
curl -s -m 20 -k -H 'Host: liguijiang.com' -o /dev/null \
  -w '  /yxl/api/health      HTTP %{http_code}\n' \
  'https://127.0.0.1/yxl/api/health'
