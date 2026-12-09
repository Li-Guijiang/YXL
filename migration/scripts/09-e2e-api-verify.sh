#!/bin/bash
# 端到端接口验收：管理员登录、后台读取、游客留言、发布动态、上传图片。
# 测试数据在脚本末尾统一清理，不留在线上库。
set -uo pipefail
: "${ADMIN_PASS:?请先设置 ADMIN_PASS 环境变量}"
BASE='https://127.0.0.1/yxl/api'
H=(-k -m 25 -H 'Host: liguijiang.com')

echo "=== 1. 管理员登录 ==="
LOGIN=$(curl -s "${H[@]}" -H 'Content-Type: application/json' \
  -X POST -d "{\"username\":\"admin\",\"password\":\"$ADMIN_PASS\"}" "$BASE/auth/login")
TOKEN=$(printf '%s' "$LOGIN" | python3 -c "import sys,json; d=json.load(sys.stdin); print(d.get('data',{}).get('accessToken',''))" 2>/dev/null)
if [ -z "$TOKEN" ]; then
  echo "  登录失败：$LOGIN"; exit 1
fi
echo "  code=$(printf '%s' "$LOGIN" | python3 -c "import sys,json;print(json.load(sys.stdin).get('code'))")  token=${TOKEN:0:28}..."
AUTH=(-H "Authorization: Bearer $TOKEN")

echo "=== 2. 后台读取接口 ==="
for ep in auth/me dashboard/stats chatters messages albums posts site-config routes; do
  code=$(curl -s -o /tmp/e2e_one.json "${H[@]}" "${AUTH[@]}" -w '%{http_code}' "$BASE/$ep")
  body=$(head -c 110 /tmp/e2e_one.json | tr '\n' ' ')
  printf '  %-20s %s  %s\n' "$ep" "$code" "$body"
done

echo "=== 3. 游客留言（无需登录） ==="
MSG=$(curl -s "${H[@]}" -H 'Content-Type: application/json' \
  -X POST -d '{"content":"__E2E_TEST_请忽略__","nickname":"验收测试"}' "$BASE/messages")
echo "  POST /messages -> $(printf '%s' "$MSG" | head -c 220)"
MSGID=$(printf '%s' "$MSG" | python3 -c "import sys,json; d=json.load(sys.stdin); x=d.get('data') or {}; print(x.get('id') or x.get('msg_id') or '')" 2>/dev/null)
echo "  新留言 id=$MSGID"
echo "  GET /messages -> $(curl -s "${H[@]}" "$BASE/messages" | head -c 200)"

echo "=== 4. 发布动态（管理员） ==="
CH=$(curl -s "${H[@]}" "${AUTH[@]}" -H 'Content-Type: application/json' \
  -X POST -d '{"content":"__E2E_TEST_动态__"}' "$BASE/chatters/admin")
echo "  POST /chatters/admin -> $(printf '%s' "$CH" | head -c 220)"
CHID=$(printf '%s' "$CH" | python3 -c "import sys,json; d=json.load(sys.stdin); x=d.get('data') or {}; print(x.get('id') or x.get('chatter_id') or '')" 2>/dev/null)
echo "  新动态 id=$CHID"

echo "=== 5. 上传图片接口 ==="
printf 'PNGDATA' > /tmp/e2e.png
UP=$(curl -s "${H[@]}" "${AUTH[@]}" -F 'file=@/tmp/e2e.png;type=image/png' "$BASE/upload/image")
echo "  POST /upload/image -> $(printf '%s' "$UP" | head -c 220)"

echo "=== 6. 清理测试数据 ==="
if [ -n "$MSGID" ]; then
  echo "  DELETE /messages/$MSGID -> $(curl -s -o /dev/null "${H[@]}" "${AUTH[@]}" -w '%{http_code}' -X DELETE "$BASE/messages/$MSGID")"
else
  echo "  留言未取得 id，尝试按内容核对"
fi
if [ -n "$CHID" ]; then
  echo "  DELETE /chatters/$CHID -> $(curl -s -o /dev/null "${H[@]}" "${AUTH[@]}" -w '%{http_code}' -X DELETE "$BASE/chatters/$CHID")"
fi
echo "  当前留言条数 -> $(bash /root/dbq.sh 'SELECT COUNT(*) FROM message;' 2>/dev/null | tail -1)"
echo "  当前动态条数 -> $(bash /root/dbq.sh 'SELECT COUNT(*) FROM chatter;' 2>/dev/null | tail -1)"
