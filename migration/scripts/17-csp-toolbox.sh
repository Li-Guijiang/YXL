#!/bin/bash
# 主站工具箱 36 个组件依赖若干外部接口（一言、天气、金价、B站热搜等），
# 而 CSP 为 connect-src 'self'，导致这些请求被全部拦截，功能不可用。
# 采用「精确域名白名单」放行必要接口，而非通配 https:，兼顾可用性与安全。
set -uo pipefail
CONF=/www/server/panel/vhost/nginx/liguijiang.com.conf
STAMP=$(date +%Y%m%d-%H%M%S)
mkdir -p /www/backup/yxl-edit
cp "$CONF" "/www/backup/yxl-edit/nginx.csp.$STAMP.conf"

python3 - <<'PY'
import io
p = "/www/server/panel/vhost/nginx/liguijiang.com.conf"
s = io.open(p, encoding="utf-8").read()

OLD = "connect-src 'self'"
NEW = ("connect-src 'self' "
       "https://v1.hitokoto.cn https://v2.xxapi.cn https://uapis.cn "
       "https://api.qrserver.com https://nominatim.openstreetmap.org")

count = s.count(OLD)
if "v1.hitokoto.cn" in s:
    print("  已包含白名单，跳过")
else:
    s = s.replace(OLD, NEW)
    io.open(p, "w", encoding="utf-8").write(s)
    print("  已放行外部接口白名单，替换 %d 处 connect-src" % count)
PY

nginx -t && nginx -s reload
sleep 1
echo "=== 响应头核对 ==="
for u in /yxl /yxl/moments; do
  echo "  --- $u ---"
  curl -s -k -m 15 -o /dev/null -D - -H 'Host: liguijiang.com' "https://127.0.0.1$u" \
    | grep -i 'content-security-policy' | tr ';' '\n' | grep 'connect-src' | head -2
done
