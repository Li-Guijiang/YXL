#!/bin/bash
# 1) /yxl/admin/ 未定义自己的 add_header，继承了 server 级严格 CSP，
#    导致 Element Plus 内联样式、blob worker、iconify 请求被拦截。
#    为后台单独定义完整安全头（子级定义 add_header 后不再继承父级，故需列全）。
# 2) platform-config.json 的 Title 仍为 Kirameku，改为 YXL 站点管理。
set -uo pipefail
CONF=/www/server/panel/vhost/nginx/liguijiang.com.conf
PC=/www/wwwroot/yxl/Kirameku-backend/admin/dist/platform-config.json
STAMP=$(date +%Y%m%d-%H%M%S)
mkdir -p /www/backup/yxl-edit
cp "$CONF" "/www/backup/yxl-edit/nginx.adminCSP.$STAMP.conf"
cp "$PC" "/www/backup/yxl-edit/platform-config.$STAMP.json"

echo "=== 1. 后台品牌标题 ==="
python3 - <<'PY'
import io, json
p = "/www/wwwroot/yxl/Kirameku-backend/admin/dist/platform-config.json"
d = json.load(io.open(p, encoding="utf-8"))
d["Title"] = "YXL 站点管理"
io.open(p, "w", encoding="utf-8").write(json.dumps(d, ensure_ascii=False, indent=2))
print("  Title ->", d["Title"])
PY

echo "=== 2. 后台专用 CSP ==="
python3 - <<'PY'
import io
p = "/www/server/panel/vhost/nginx/liguijiang.com.conf"
s = io.open(p, encoding="utf-8").read()
start = s.find("    location /yxl/admin/ {")
if start == -1:
    raise SystemExit("未找到 location /yxl/admin/")
end = s.find("\n    }", start)
if end == -1:
    raise SystemExit("未找到 admin location 结束")
end += len("\n    }")
block = """    location /yxl/admin/ {
        proxy_pass http://127.0.0.1:8000/admin/;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        add_header Content-Security-Policy "default-src 'self'; img-src 'self' data: blob: https:; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline' 'unsafe-eval' blob:; font-src 'self' data:; connect-src 'self' https:; worker-src 'self' blob:; media-src 'self' blob: https:; base-uri 'none'; form-action 'self'; frame-ancestors 'self'" always;
        add_header X-Content-Type-Options nosniff always;
        add_header X-Frame-Options DENY always;
        add_header Referrer-Policy strict-origin-when-cross-origin always;
        add_header Permissions-Policy "camera=(), microphone=(), geolocation=()" always;
        add_header Strict-Transport-Security "max-age=15552000" always;
    }"""
s = s[:start] + block + s[end:]
io.open(p, "w", encoding="utf-8").write(s)
print("  已写入后台专用安全头")
PY

nginx -t && nginx -s reload
echo "=== 3. 响应头验收 ==="
curl -s -k -m 15 -o /dev/null -D - -H 'Host: liguijiang.com' 'https://127.0.0.1/yxl/admin/' \
  | grep -iE '^HTTP|content-security-policy|x-frame-options|x-content-type' | head -6
