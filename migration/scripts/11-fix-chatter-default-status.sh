#!/bin/bash
# 后台「新增说说」表单默认 status=draft，而前台 /yxl/moments 只拉 published。
# 改为默认「已发布」，保证杨小丽在后台写完保存后，前台刷新即可见。
# 仅替换构建产物中的表单默认值字符串，不动筛选下拉里的 draft 选项。
set -uo pipefail
: "${ADMIN_PASS:?请先设置 ADMIN_PASS 环境变量}"
JS=/www/wwwroot/yxl/Kirameku-backend/admin/dist/static/js
BAK=/www/backup/yxl-admin-js-status.$(date +%Y%m%d-%H%M%S)
mkdir -p "$BAK"
cp -a "$JS" "$BAK/js"
echo "  备份：$BAK/js"

python3 - <<'PY'
import glob, io, os
d = "/www/wwwroot/yxl/Kirameku-backend/admin/dist/static/js"
target = "status:`draft`"
repl = "status:`published`"
total = 0
for p in sorted(glob.glob(os.path.join(d, "*.js"))):
    s = io.open(p, encoding="utf-8", errors="replace").read()
    n = s.count(target)
    if n:
        io.open(p, "w", encoding="utf-8").write(s.replace(target, repl))
        total += n
        print("  %-42s %d 处" % (os.path.basename(p), n))
print("  共替换 %d 处" % total)
PY

echo "=== 校验 ==="
echo "  残留 status:\`draft\` : $(grep -roh 'status:\`draft\`' "$JS" --include='*.js' 2>/dev/null | wc -l)"
echo "  新增 status:\`published\` : $(grep -roh 'status:\`published\`' "$JS" --include='*.js' 2>/dev/null | wc -l)"

echo "=== 模拟后台发布（published）并验证前台可见 ==="
BASE='https://127.0.0.1/yxl/api'
H=(-k -m 25 -H 'Host: liguijiang.com')
LOGIN=$(curl -s "${H[@]}" -H 'Content-Type: application/json' \
  -X POST -d "{\"username\":\"admin\",\"password\":\"$ADMIN_PASS\"}" "$BASE/auth/login")
TOKEN=$(printf '%s' "$LOGIN" | python3 -c "import sys,json;print(json.load(sys.stdin)['data']['accessToken'])" 2>/dev/null)
AUTH=(-H "Authorization: Bearer $TOKEN")
CH=$(curl -s "${H[@]}" "${AUTH[@]}" -H 'Content-Type: application/json' \
  -X POST -d '{"content":"__E2E_发布可见性__","status":"published"}' "$BASE/chatters")
echo "  POST -> $(printf '%s' "$CH" | head -c 160)"
CHID=$(printf '%s' "$CH" | python3 -c "import sys,json;print(json.load(sys.stdin).get('id',''))" 2>/dev/null)
echo "  前台 GET /chatters 命中: $(curl -s "${H[@]}" "$BASE/chatters?status=published&page=1&size=50" | grep -c '__E2E_发布可见性__') 条"
if [ -n "$CHID" ]; then
  echo "  清理 DELETE -> $(curl -s -o /dev/null "${H[@]}" "${AUTH[@]}" -w '%{http_code}' -X DELETE "$BASE/chatters/$CHID")"
fi
echo "  最终动态条数: $(bash /root/dbq.sh 'SELECT COUNT(*) FROM chatter;' 2>/dev/null | tail -1)"
