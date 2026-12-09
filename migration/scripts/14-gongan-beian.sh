#!/bin/bash
# 公安联网备案 + 工信部备案号更新（-2 → -1），全站显眼展示。
# 1) siteConfig.ts：icpConfig 改为 -1，gonganConfig 填入备案号与图标
# 2) 新建 components/layout/BeianBar.tsx：所有页面底部固定备案栏（警徽 + 双备案号）
# 3) app/layout.tsx 挂载 BeianBar
# 4) Nginx 精确直供 gongan-beian.png（绕过 Next public 构建快照）
# 5) 串行重建前端并验收
set -uo pipefail
FE=/www/wwwroot/yxl/Kirameku
CONF=/www/server/panel/vhost/nginx/liguijiang.com.conf
STAMP=$(date +%Y%m%d-%H%M%S)
mkdir -p /www/backup/yxl-edit
cp "$FE/siteConfig.ts" "/www/backup/yxl-edit/siteConfig.beian.$STAMP.ts"
cp "$FE/app/layout.tsx" "/www/backup/yxl-edit/layout.beian.$STAMP.tsx"

echo "=== 1. 更新 siteConfig 备案配置 ==="
python3 - <<'PY'
import io
p = "/www/wwwroot/yxl/Kirameku/siteConfig.ts"
s = io.open(p, encoding="utf-8").read()
s = s.replace('name: "黔ICP备2026016307号-2"', 'name: "黔ICP备2026016307号-1"')
old = '''  // 公安联网备案（本站未单独办理，留空则不展示）
  gonganConfig: {
    name: "",
    link: "",
    badgeImage: "",
  },'''
new = '''  // 公安联网备案（贵公网安备 520522022522645号）
  gonganConfig: {
    name: "贵公网安备520522022522645号",
    link: "https://www.beian.gov.cn/portal/registerSystemInfo?recordcode=520522022522645",
    badgeImage: "/yxl/gongan-beian.png",
  },'''
if old in s:
    s = s.replace(old, new, 1)
    print("  公安备案配置已写入")
else:
    print("  警告：未匹配到 gonganConfig 原文本，请人工核对")
io.open(p, "w", encoding="utf-8").write(s)
print("  ICP:", "黔ICP备2026016307号-1" if '号-1"' in s else "未确认")
PY

echo "=== 2. 新建全站备案栏组件 ==="
cat > "$FE/components/layout/BeianBar.tsx" <<'EOF'
"use client";

import { siteConfig } from "@/siteConfig";

/**
 * 全站页脚备案栏：工信部备案 + 公安联网备案，固定显示在每一页底部。
 * 采用高对比底色与警徽图标，满足备案信息清晰可辨的要求。
 */
export default function BeianBar() {
  const icp = siteConfig.icpConfig;
  const ga = siteConfig.gonganConfig;

  return (
    <footer className="relative z-30 w-full border-t border-slate-200/70 dark:border-slate-700/60 bg-white/70 dark:bg-slate-900/70 backdrop-blur-md">
      <div className="mx-auto max-w-6xl px-4 py-3 flex flex-col sm:flex-row items-center justify-center gap-x-6 gap-y-2 text-xs sm:text-sm text-slate-600 dark:text-slate-300">
        {icp?.name && (
          <a
            href={icp.link}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors"
          >
            <span className="font-semibold tracking-wide">{icp.name}</span>
          </a>
        )}
        {ga?.name && (
          <a
            href={ga.link}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors"
          >
            {ga.badgeImage && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={ga.badgeImage}
                alt="公安联网备案"
                className="w-5 h-5 object-contain"
              />
            )}
            <span className="font-semibold tracking-wide">{ga.name}</span>
          </a>
        )}
        <span className="hidden sm:inline text-slate-400 dark:text-slate-500">|</span>
        <span className="text-slate-500 dark:text-slate-400">© 2026 YXL · 本站内容仅作私人纪念</span>
      </div>
    </footer>
  );
}
EOF
echo "  BeianBar.tsx 已创建"

echo "=== 3. layout.tsx 挂载备案栏 ==="
python3 - <<'PY'
import io
p = "/www/wwwroot/yxl/Kirameku/app/layout.tsx"
s = io.open(p, encoding="utf-8").read()
if "BeianBar" in s:
    print("  已挂载，跳过")
else:
    s = s.replace(
        'import WelcomeScreen from "@/components/layout/WelcomeScreen";',
        'import WelcomeScreen from "@/components/layout/WelcomeScreen";\nimport BeianBar from "@/components/layout/BeianBar";')
    s = s.replace(
        '                  <ClientWidgets />',
        '                  <ClientWidgets />\n                  <BeianBar />')
    io.open(p, "w", encoding="utf-8").write(s)
    print("  已挂载 BeianBar")
PY

echo "=== 4. Nginx 精确直供公安图标 ==="
python3 - <<'PY'
import io
p = "/www/server/panel/vhost/nginx/liguijiang.com.conf"
s = io.open(p, encoding="utf-8").read()
if "location = /yxl/gongan-beian.png" in s:
    print("  已存在，跳过")
else:
    marker = "    location /yxl/api/music {"
    block = """    # 公安备案警徽：Nginx 直供，绕过 Next public 构建快照
    location = /yxl/gongan-beian.png {
        alias /www/wwwroot/yxl/Kirameku/public/images/gongan-beian.png;
        add_header Cache-Control "public, max-age=86400" always;
    }

"""
    if marker not in s:
        raise SystemExit("未找到锚点 location /yxl/api/music")
    s = s.replace(marker, block + marker, 1)
    io.open(p, "w", encoding="utf-8").write(s)
    print("  已插入图标直供 location")
PY
nginx -t && nginx -s reload

echo "=== 5. 串行重建前端 ==="
cd "$FE"
pm2 stop yxl-frontend >/dev/null 2>&1
pm2 stop yxl-backend  >/dev/null 2>&1
systemctl stop mysqld 2>/dev/null
sleep 3
export NODE_OPTIONS=--max-old-space-size=1400 NEXT_TELEMETRY_DISABLED=1
rm -rf .next
./node_modules/.bin/next build > /www/wwwroot/yxl/build-beian.log 2>&1
echo "  构建退出码 $?"
if [ ! -f .next/BUILD_ID ]; then
  echo "  构建失败："; tail -25 /www/wwwroot/yxl/build-beian.log
  systemctl start mysqld; sleep 3
  pm2 start yxl-backend >/dev/null 2>&1; pm2 restart yxl-frontend >/dev/null 2>&1
  exit 1
fi
systemctl start mysqld; sleep 4
pm2 start yxl-backend >/dev/null 2>&1
pm2 restart yxl-frontend >/dev/null 2>&1
sleep 12

echo "=== 6. 验收 ==="
printf '  图标        %s\n' "$(curl -s -o /dev/null -k -m 15 -H 'Host: liguijiang.com' -w '%{http_code}' 'https://127.0.0.1/yxl/gongan-beian.png')"
for p in /yxl /yxl/music /yxl/messages /yxl/about /yxl/admin/; do
  printf '  %-14s %s\n' "$p" "$(curl -s -o /dev/null -k -m 20 -H 'Host: liguijiang.com' -w '%{http_code}' "https://127.0.0.1$p")"
done
echo "  首页备案命中："
curl -s -k -m 20 -H 'Host: liguijiang.com' 'https://127.0.0.1/yxl' | grep -o '黔ICP备2026016307号-1\|贵公网安备520522022522645号' | sort -u
