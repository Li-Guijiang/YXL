#!/usr/bin/env bash
set -uo pipefail
WEB=/www/wwwroot/liguijiang.com/web
TS=$(date +%m%d%H%M%S)
echo "=== backup old sw.js & app.js ==="
cp -a "$WEB/sw.js" "$WEB/sw.js.bak-cache-$TS" && echo "backup sw.js"
cp -a "$WEB/assets/js/app.js" "$WEB/assets/js/app.js.bak-cache-$TS" && echo "backup app.js"
echo "=== install kill-switch sw.js ==="
cp /root/sw-killswitch.js "$WEB/sw.js"
chmod 644 "$WEB/sw.js"
wc -c "$WEB/sw.js"
echo "=== disable re-registration in main site app.js ==="
grep -n 'serviceWorker.register' "$WEB/assets/js/app.js" || true
python3 - <<'PY'
import io
p = "/www/wwwroot/liguijiang.com/web/assets/js/app.js"
s = io.open(p, encoding="utf-8", errors="replace").read()
old = 'navigator.serviceWorker.register("/sw.js").catch(() => {});'
new = '/* YXL cache fix: 不再注册全局 Service Worker，避免污染 /yxl 子站缓存 */ void 0;'
if old in s:
    s = s.replace(old, new, 1)
    io.open(p, "w", encoding="utf-8", newline="\n").write(s)
    print("app.js registration disabled")
else:
    print("WARN: registration line not found")
PY
echo "=== verify ==="
grep -c 'void 0;' "$WEB/assets/js/app.js" | head -1
head -6 "$WEB/sw.js"
