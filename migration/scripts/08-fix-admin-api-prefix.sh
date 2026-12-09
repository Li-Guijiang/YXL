#!/bin/bash
# 管理后台接口前缀修复：
# 本地构建的 Vue SPA 把接口硬编码为 /api/xxx，而线上统一走 /yxl/api/xxx。
# 后台 axios 封装未设置 baseURL（仅 timeout/headers），因此直接替换字符串即可。
# 主站 liguijiang.com 的 /api/ 属于 8010 服务，不能改动，故只改后台构建产物。
set -euo pipefail
: "${ADMIN_PASS:?请先设置 ADMIN_PASS 环境变量}"
JS=/www/wwwroot/yxl/Kirameku-backend/admin/dist/static/js
BAK=/www/backup/yxl-admin-js.$(date +%Y%m%d-%H%M%S)
mkdir -p "$BAK"
cp -a "$JS" "$BAK/js"
echo "  备份：$BAK/js"

python3 - <<'PY'
import glob, io, os
d = "/www/wwwroot/yxl/Kirameku-backend/admin/dist/static/js"
changed = 0
total = 0
for p in sorted(glob.glob(os.path.join(d, "*.js"))):
    s = io.open(p, encoding="utf-8", errors="replace").read()
    n = s.count("`/api/") + s.count('"/api/')
    o = s.replace("`/api/", "`/yxl/api/").replace('"/api/', '"/yxl/api/')
    if o != s:
        io.open(p, "w", encoding="utf-8").write(o)
        changed += 1
        total += n
        print("  %-42s %d 处" % (os.path.basename(p), n))
print("  修改 %d 个文件，共 %d 处" % (changed, total))
PY

echo "=== 残留检查 ==="
if grep -rl '`/api/' "$JS" --include='*.js' 2>/dev/null | head -5; then
  echo "  ！仍有残留"
else
  echo "  已清零"
fi
echo "  新前缀出现次数：$(grep -roh '/yxl/api/' "$JS" --include='*.js' 2>/dev/null | wc -l)"

echo "=== 管理员登录验证 ==="
curl -s -m 20 -k -H 'Host: liguijiang.com' -H 'Content-Type: application/json' \
  -X POST -d "{\"username\":\"admin\",\"password\":\"$ADMIN_PASS\"}" \
  'https://127.0.0.1/yxl/api/auth/login' | head -c 320; echo

echo "=== 后端可用接口（OpenAPI） ==="
curl -s -m 20 http://127.0.0.1:8000/openapi.json | python3 -c "
import json,sys
d=json.load(sys.stdin)
ps=sorted(d.get('paths',{}).keys())
print('  共 %d 条' % len(ps))
for p in ps: print('   ', p)
" 2>&1 | head -90

echo "=== 后台页面可达性 ==="
for u in /yxl/admin/ /yxl/admin/static/js/index-BveNtp_6.js; do
  printf '  %-52s %s\n' "$u" "$(curl -s -o /dev/null -k -m 15 -H 'Host: liguijiang.com' -w '%{http_code}' "https://127.0.0.1$u")"
done
