#!/bin/bash
# 管理后台加备案栏：在 index.html 注入固定的底部备案条（独立于 Vue 渲染，
# 登录页与后台首页均可见），图标用 /yxl/admin/gongan-beian.png 直供。
set -uo pipefail
DIST=/www/wwwroot/yxl/Kirameku-backend/admin/dist
CONF=/www/server/panel/vhost/nginx/liguijiang.com.conf
STAMP=$(date +%Y%m%d-%H%M%S)
mkdir -p /www/backup/yxl-edit
cp "$DIST/index.html" "/www/backup/yxl-edit/admin-index.beian.$STAMP.html"

echo "=== 1. 后台图标就位 ==="
cp /www/wwwroot/yxl/Kirameku/public/images/gongan-beian.png "$DIST/gongan-beian.png"

echo "=== 2. 注入备案栏到 index.html ==="
python3 - <<'PY'
import io
p = "/www/wwwroot/yxl/Kirameku-backend/admin/dist/index.html"
s = io.open(p, encoding="utf-8").read()
if "yxl-admin-beian" in s:
    print("  已注入，跳过")
else:
    css = """    <style id="yxl-admin-beian-style">
      #yxl-admin-beian{position:fixed;left:0;right:0;bottom:0;z-index:9999;
        display:flex;flex-wrap:wrap;gap:6px 18px;align-items:center;justify-content:center;
        padding:7px 12px;background:rgba(15,23,42,.92);color:#94a3b8;
        font:12px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;
        border-top:1px solid rgba(148,163,184,.25);backdrop-filter:blur(6px)}
      #yxl-admin-beian a{color:#94a3b8;text-decoration:none;display:inline-flex;align-items:center;gap:5px}
      #yxl-admin-beian a:hover{color:#38bdf8}
      #yxl-admin-beian img{width:16px;height:16px;object-fit:contain}
      @media(max-width:640px){#yxl-admin-beian{flex-direction:column;gap:3px;font-size:11px}}
    </style>
"""
    bar = """  <div id="yxl-admin-beian">
    <a href="https://beian.miit.gov.cn/" target="_blank" rel="noopener noreferrer">黔ICP备2026016307号-1</a>
    <a href="https://www.beian.gov.cn/portal/registerSystemInfo?recordcode=520522022522645" target="_blank" rel="noopener noreferrer">
      <img src="/yxl/admin/gongan-beian.png" alt="公安联网备案" />贵公网安备520522022522645号
    </a>
  </div>
"""
    s = s.replace("  </body>", css + "  </body>")
    s = s.replace("</body>", bar + "</body>")
    io.open(p, "w", encoding="utf-8").write(s)
    print("  已注入备案栏")
PY

echo "=== 3. Nginx 直供后台图标 ==="
python3 - <<'PY'
import io
p = "/www/server/panel/vhost/nginx/liguijiang.com.conf"
s = io.open(p, encoding="utf-8").read()
if "location = /yxl/admin/gongan-beian.png" in s:
    print("  已存在，跳过")
else:
    marker = "    location /yxl/admin/ {"
    block = """    location = /yxl/admin/gongan-beian.png {
        alias /www/wwwroot/yxl/Kirameku-backend/admin/dist/gongan-beian.png;
        add_header Cache-Control "public, max-age=86400" always;
    }

"""
    if marker not in s:
        raise SystemExit("未找到锚点")
    s = s.replace(marker, block + marker, 1)
    io.open(p, "w", encoding="utf-8").write(s)
    print("  已插入后台图标直供 location")
PY
nginx -t && nginx -s reload

echo "=== 4. 验收 ==="
printf '  后台图标  %s\n' "$(curl -s -o /dev/null -k -m 15 -H 'Host: liguijiang.com' -w '%{http_code}' 'https://127.0.0.1/yxl/admin/gongan-beian.png')"
echo "  后台 HTML 备案命中："
curl -s -k -m 15 -H 'Host: liguijiang.com' 'https://127.0.0.1/yxl/admin/' | grep -o '黔ICP备2026016307号-1\|贵公网安备520522022522645号' | sort -u
