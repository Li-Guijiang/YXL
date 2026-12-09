#!/bin/bash
set -uo pipefail

APP=/www/wwwroot/yxl/Kirameku
CONF=/www/server/panel/vhost/nginx/liguijiang.com.conf
TS=$(date +%Y%m%d-%H%M%S)

echo "=== 1. 启动 /yxl 前端实例（3001）==="
pm2 delete yxl-frontend >/dev/null 2>&1 || true
cd "$APP"
PORT=3001 pm2 start ./node_modules/.bin/next --name yxl-frontend -- start -p 3001 -H 127.0.0.1 >/dev/null 2>&1
sleep 12
pm2 list | grep -E "yxl-frontend|dream-frontend" || true
echo "--- 直连 3001 自检 ---"
for p in /yxl/ /yxl/posts /yxl/about; do
  printf "%-14s " "$p"
  curl -s -o /dev/null -m 20 -w "%{http_code}\n" "http://127.0.0.1:3001$p"
done

echo "=== 2. 写入 Nginx 配置 ==="
cp "$CONF" "$CONF.bak.yxl-$TS"
echo "已备份：$CONF.bak.yxl-$TS"

python3 - "$CONF" <<'PY'
import sys, io, re
path = sys.argv[1]
src = io.open(path, encoding='utf-8').read()
if 'location /yxl/' in src:
    print('配置中已存在 /yxl 段，跳过插入')
    sys.exit(0)

snippet = '''
    # ---- YXL 专属站点（/yxl：独立 Next.js 实例 3001，接口同源走 8000）----
    location = /yxl { return 301 /yxl/; }

    location /yxl/api/ {
        proxy_pass http://127.0.0.1:8000/api/;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 120s;
    }

    location /yxl/uploads/ {
        proxy_pass http://127.0.0.1:8000/uploads/;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    }

    location /yxl/admin/ {
        proxy_pass http://127.0.0.1:8000/admin/;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    }

    # 静态单页保底站点（生日文案与彩蛋的纯静态版）
    location /yxl/wish/ {
        alias /www/wwwroot/yxl/wish/;
        index index.html;
        try_files $uri $uri/ =404;
    }

    location /yxl/ {
        proxy_pass http://127.0.0.1:3001;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";

        # 禁缓存，避免 Next 重新构建后返回旧 HTML
        proxy_no_cache 1;
        proxy_cache_bypass 1;
        proxy_cache off;

        # Next 客户端需要内联脚本完成水合，此处单独放开 CSP
        add_header Content-Security-Policy "default-src 'self'; img-src 'self' data: blob: https:; media-src 'self' blob: https:; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline' 'unsafe-eval'; font-src 'self' data:; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'self'" always;
        add_header X-Content-Type-Options nosniff always;
        add_header Referrer-Policy strict-origin-when-cross-origin always;
        add_header Strict-Transport-Security "max-age=15552000" always;
    }

'''
# 插到 443 server 块内最后一个 location / 之前
anchor = '    location / {'
idx = src.find(anchor)
if idx == -1:
    print('未找到插入锚点，放弃修改')
    sys.exit(1)
out = src[:idx] + snippet + src[idx:]
io.open(path, 'w', encoding='utf-8').write(out)
print('已插入 /yxl 配置段')
PY

echo "=== 3. 校验并重载 Nginx ==="
if nginx -t 2>&1 | grep -q "successful"; then
  nginx -s reload 2>/dev/null || systemctl reload nginx 2>/dev/null || /etc/init.d/nginx reload
  echo "Nginx 已重载"
else
  echo "配置校验失败，回滚"
  nginx -t
  cp "$CONF.bak.yxl-$TS" "$CONF"
  exit 1
fi
sleep 2

echo "=== 4. 公网路径自检 ==="
for p in /yxl /yxl/ /yxl/posts /yxl/moments /yxl/photowall /yxl/about /yxl/messages /yxl/novel /yxl/bookmark /yxl/projects /yxl/friends /yxl/timeline /yxl/music /yxl/garden /yxl/api/health /yxl/feed; do
  printf "%-22s " "$p"
  curl -s -o /dev/null -m 25 -k -H "Host: liguijiang.com" -w "%{http_code}\n" "https://127.0.0.1$p"
done
