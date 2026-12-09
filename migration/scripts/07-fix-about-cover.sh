#!/bin/bash
# 关于页顶部封面：原为旧班级合照（9c33...png），替换为杨小丽单人照。
# 不重建前端：用真实 PNG 覆盖原文件，并由 Nginx 精确 location 直供，
# 绕开 Next 构建期对 public/ 的静态快照，零中断生效。
set -euo pipefail
FE=/www/wwwroot/yxl/Kirameku/public/images
OLD=$FE/9c33b42c990125ea5e9fd540845b1755.png
SRC=$FE/yxl/yxl-03.jpg
CONF=/www/server/panel/vhost/nginx/liguijiang.com.conf

mkdir -p /www/backup/yxl-nginx
cp "$OLD" "/www/backup/yxl-nginx/about-cover.original.$(date +%Y%m%d-%H%M%S).png"

/www/wwwroot/yxl/venv/bin/python - <<'PY'
from PIL import Image
src = "/www/wwwroot/yxl/Kirameku/public/images/yxl/yxl-03.jpg"
dst = "/www/wwwroot/yxl/Kirameku/public/images/9c33b42c990125ea5e9fd540845b1755.png"
im = Image.open(src).convert("RGB")
w, h = im.size
# 桌面端容器约 900x256、移动端约 375x144，按 3.5:1 取水平带，焦点落在面部
band = int(w / 3.5)
if band > h:
    band = h
top = int(h * 0.26)
if top + band > h:
    top = h - band
crop = im.crop((0, top, w, top + band))
cover = crop.resize((1400, 400), Image.LANCZOS)
cover.save(dst, "PNG", optimize=True)
print("  生成封面: 原图 %s -> %s, 裁切起点 y=%d" % (im.size, cover.size, top))
PY

python3 - <<'PY'
import io
p = "/www/server/panel/vhost/nginx/liguijiang.com.conf"
s = io.open(p, encoding="utf-8").read()
if "location = /yxl/images/9c33b42c990125ea5e9fd540845b1755.png" in s:
    print("  封面 location 已存在，跳过")
else:
    marker = "    location /yxl/api/music {"
    block = """    # 关于页封面：由 Nginx 直供真实 PNG，避免 Next public 快照旧图
    location = /yxl/images/9c33b42c990125ea5e9fd540845b1755.png {
        alias /www/wwwroot/yxl/Kirameku/public/images/9c33b42c990125ea5e9fd540845b1755.png;
        add_header Cache-Control "public, max-age=86400" always;
        add_header X-Content-Type-Options nosniff always;
    }

"""
    if marker not in s:
        raise SystemExit("未找到锚点 location /yxl/api/music，中止")
    s = s.replace(marker, block + marker, 1)
    io.open(p, "w", encoding="utf-8").write(s)
    print("  已插入封面精确 location")
PY

nginx -t && nginx -s reload
sleep 1
echo "=== 验收 ==="
curl -s -k -m 20 -H 'Host: liguijiang.com' -D /tmp/cover.hdr -o /tmp/cover.bin \
  'https://127.0.0.1/yxl/images/9c33b42c990125ea5e9fd540845b1755.png'
grep -iE '^HTTP|^Content-Type|^Content-Length' /tmp/cover.hdr
file /tmp/cover.bin
