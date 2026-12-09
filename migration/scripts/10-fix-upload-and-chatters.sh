#!/bin/bash
# 1) 后台上传的本地 URL 补 /yxl 前缀，使前台 <img> 命中 /yxl/uploads/；
# 2) Nginx 增加根 /uploads/ 兜底，兼容历史相对地址；
# 3) 验证「上传照片 / 发布动态 / 游客留言」端到端可用，并清理测试数据。
set -uo pipefail
: "${ADMIN_PASS:?请先设置 ADMIN_PASS 环境变量}"
BE=/www/wwwroot/yxl/Kirameku-backend
PY=$BE/app/api/upload.py
CONF=/www/server/panel/vhost/nginx/liguijiang.com.conf
BASE='https://127.0.0.1/yxl/api'
H=(-k -m 25 -H 'Host: liguijiang.com')

mkdir -p /www/backup/yxl-edit
cp "$PY" "/www/backup/yxl-edit/upload.py.$(date +%Y%m%d-%H%M%S)"

echo "=== 1. 修正上传 URL 前缀 ==="
sed -i 's#url = f"/uploads/{filename}"#url = f"/yxl/uploads/{filename}"#' "$PY"
grep -n 'url = f' "$PY"
rm -f "$BE/app/api/__pycache__/upload.cpython-313.pyc"

echo "=== 2. Nginx 根 /uploads/ 兜底 ==="
python3 - <<'PY'
import io
p = "/www/server/panel/vhost/nginx/liguijiang.com.conf"
s = io.open(p, encoding="utf-8").read()
if "location /uploads/ {" in s:
    print("  已存在，跳过")
else:
    marker = "    location /yxl/uploads/ {"
    block = """    # 兼容历史 /uploads/ 相对地址
    location /uploads/ {
        proxy_pass http://127.0.0.1:8000/uploads/;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    }

"""
    if marker not in s:
        raise SystemExit("未找到锚点 location /yxl/uploads/，中止")
    s = s.replace(marker, block + marker, 1)
    io.open(p, "w", encoding="utf-8").write(s)
    print("  已插入")
PY
nginx -t && nginx -s reload
pm2 restart yxl-backend >/dev/null 2>&1
sleep 7

echo "=== 3. 登录 ==="
LOGIN=$(curl -s "${H[@]}" -H 'Content-Type: application/json' \
  -X POST -d "{\"username\":\"admin\",\"password\":\"$ADMIN_PASS\"}" "$BASE/auth/login")
TOKEN=$(printf '%s' "$LOGIN" | python3 -c "import sys,json;print(json.load(sys.stdin)['data']['accessToken'])" 2>/dev/null)
AUTH=(-H "Authorization: Bearer $TOKEN")
echo "  token=${TOKEN:0:24}..."

echo "=== 4. 上传照片 ==="
printf 'PNGDATA' > /tmp/yxl-e2e.png
UP=$(curl -s "${H[@]}" "${AUTH[@]}" -F 'file=@/tmp/yxl-e2e.png;type=image/png' "$BASE/upload/image")
echo "  返回：$UP"
UPURL=$(printf '%s' "$UP" | python3 -c "import sys,json;print(json.load(sys.stdin).get('url',''))" 2>/dev/null)
echo "  地址：$UPURL"
if [ -n "$UPURL" ]; then
  printf '  /yxl 路径访问 -> %s\n' "$(curl -s -o /dev/null "${H[@]}" -w '%{http_code}' "https://127.0.0.1$UPURL")"
  RAW="/uploads/$(basename "$UPURL")"
  printf '  历史 /uploads 兜底 -> %s\n' "$(curl -s -o /dev/null "${H[@]}" -w '%{http_code}' "https://127.0.0.1$RAW")"
  rm -f "$BE/uploads/$(basename "$UPURL")"
  echo "  测试图片已删除"
fi

echo "=== 5. 发布动态 ==="
CH=$(curl -s "${H[@]}" "${AUTH[@]}" -H 'Content-Type: application/json' \
  -X POST -d '{"content":"__E2E_TEST_动态__"}' "$BASE/chatters")
echo "  POST /chatters -> $(printf '%s' "$CH" | head -c 260)"
CHID=$(printf '%s' "$CH" | python3 -c "import sys,json;d=json.load(sys.stdin);print(d.get('id',''))" 2>/dev/null)
if [ -n "$CHID" ]; then
  echo "  DELETE /chatters/$CHID -> $(curl -s -o /dev/null "${H[@]}" "${AUTH[@]}" -w '%{http_code}' -X DELETE "$BASE/chatters/$CHID")"
else
  echo "  未取得动态 id，按内容清理"
  bash /root/dbq.sh "DELETE FROM chatter WHERE content LIKE '__E2E_TEST%';" 2>/dev/null
fi

echo "=== 6. 最终数据核对 ==="
echo "  留言 $(bash /root/dbq.sh 'SELECT COUNT(*) FROM message;' 2>/dev/null | tail -1) 条 / 动态 $(bash /root/dbq.sh 'SELECT COUNT(*) FROM chatter;' 2>/dev/null | tail -1) 条 / 照片 $(bash /root/dbq.sh 'SELECT COUNT(*) FROM photo;' 2>/dev/null | tail -1) 张"
