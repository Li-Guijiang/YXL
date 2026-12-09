#!/usr/bin/env bash
# 修复不可达的外部依赖，并同步收紧 CSP。
#
# 背景：以下三个外部资源在国内网络长期不可达或已失效，会直接导致功能异常：
#   1. nominatim.openstreetmap.org  —— 天气组件的反向地理编码，国内连接超时，
#      首次进入天气组件需额外等待数十秒，最终仍退回 IP 定位。
#   2. www.google.com/s2/favicons    —— 搜索组件的站点图标，图标全部加载失败。
#   3. cdn.jsdelivr.net/pyodide      —— Python 演练场的运行时，脚本加载失败。
#
# 方案：
#   * 反向地理编码改为本地最近城市查表（新增 cnCities.ts，覆盖 104 个主要城市，
#     最近城市超过 150 公里则放弃判定，退回接口按 IP 定位）。
#   * 站点图标改用 favicon.im。
#   * Pyodide 改用 registry.npmmirror.com 镜像。
#   * Nginx CSP 移除 nominatim 域名，放行 registry.npmmirror.com。
#
# 用法：在仓库根目录执行
#   SSH_HOST=x SSH_USER=root SSH_KEY=~/.ssh/key bash migration/scripts/18-fix-cdn-deps.sh
set -euo pipefail

APP_DIR="${APP_DIR:-/www/wwwroot/yxl/Kirameku}"
NGINX_CONF="${NGINX_CONF:-/www/server/panel/vhost/nginx/liguijiang.com.conf}"
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PATCHES="$(cd "$HERE/../patches" && pwd)"

echo "== 1. 上传组件源码 =="
cp "$PATCHES/cnCities.ts"          "$APP_DIR/components/widgets/toolbox/cnCities.ts"
cp "$PATCHES/WeatherApp.tsx"       "$APP_DIR/components/widgets/toolbox/WeatherApp.tsx"
cp "$PATCHES/SearchApp.tsx"        "$APP_DIR/components/widgets/toolbox/SearchApp.tsx"
cp "$PATCHES/python-page.tsx"      "$APP_DIR/app/garden/python/page.tsx"
cp "$PATCHES/MusicProvider.tsx"    "$APP_DIR/components/providers/MusicProvider.tsx"
cp "$PATCHES/ProfileCard.tsx"      "$APP_DIR/components/home/ProfileCard.tsx"

echo "== 2. 调整 CSP =="
python3 "$HERE/18-csp-drop-nominatim.py"
nginx -t
nginx -s reload

echo "== 3. 串行构建（低内存服务器需先停服务） =="
cd "$APP_DIR"
cp -a .next ".next.bak-$(date +%H%M%S)" 2>/dev/null || true
pm2 stop yxl-frontend yxl-backend >/dev/null 2>&1 || true
sync; echo 3 > /proc/sys/vm/drop_caches 2>/dev/null || true
NODE_OPTIONS=--max-old-space-size=1400 NEXT_TELEMETRY_DISABLED=1 npm run build 2>&1 | tail -30
pm2 restart yxl-frontend yxl-backend || pm2 start yxl-frontend yxl-backend
sleep 6
pm2 list --no-color | grep yxl || true

echo "== 完成，请按以下项验收 =="
cat <<'TIP'
1. 天气组件：进入后应立即出数据，控制台无 nominatim 请求；
2. 搜索组件：结果卡片左侧出现站点图标；
3. /yxl/garden/python：控制台加载 registry.npmmirror.com 资源，无 CSP 拦截。
TIP
