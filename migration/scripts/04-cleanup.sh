#!/bin/bash
set -uo pipefail
BK=/www/backup/yxl-migrate/latest
CONF=/www/server/panel/vhost/nginx/liguijiang.com.conf

echo "================ 清理前校验 ================"
echo "--- 页面状态 ---"
fail=0
for p in /yxl /yxl/posts /yxl/moments /yxl/photowall /yxl/about /yxl/messages /yxl/api/health; do
  code=$(curl -s -o /dev/null -k -m 15 -H "Host: liguijiang.com" -w "%{http_code}" "https://127.0.0.1$p")
  printf "%-20s %s\n" "$p" "$code"
  [ "$code" = "200" ] || fail=1
done

echo "--- 首页关键信息 ---"
curl -s -k -m 15 -H "Host: liguijiang.com" https://127.0.0.1/yxl > /tmp/home.html
grep -o "YXL[^<\"]\{0,10\}" /tmp/home.html | sort -u | head -4
grep -o "杨小丽" /tmp/home.html | head -1
echo "品牌残留检查（应为空）："
grep -o "梦境\|IT联邦\|李贵江" /tmp/home.html | sort -u || echo "  无残留"

echo "--- 数据计数 ---"
bash /root/dbq.sh 'select count(*) from post;' 2>/dev/null | tr '\n' ' '
bash /root/dbq.sh 'select count(*) from chatter;' 2>/dev/null | tr '\n' ' '
bash /root/dbq.sh 'select count(*) from photo;' 2>/dev/null | tr '\n' ' '

if [ "$fail" = "1" ]; then
  echo ""
  echo "存在非 200 页面，中止清理"
  exit 1
fi

echo ""
echo "================ 开始清理旧站 ================"
BEFORE=$(df -m / | awk 'NR==2{print $3}')
DIRBEFORE=$(du -sm /www/wwwroot/dream | cut -f1)

echo "1) 停止旧前端进程"
pm2 delete dream-frontend >/dev/null 2>&1 && echo "   dream-frontend 已删除" || echo "   无该进程"

echo "2) 归档旧域名 Nginx 配置"
mkdir -p "$BK/removed-config"
mv /www/server/panel/vhost/nginx/dream-space.vip.conf "$BK/removed-config/" 2>/dev/null && echo "   dream-space.vip.conf 已移出" || echo "   配置已不存在"
for f in /www/server/panel/vhost/nginx/dream-space.vip.conf.bak.*; do
  [ -e "$f" ] && mv "$f" "$BK/removed-config/" 2>/dev/null
done

echo "3) 校验并重载 Nginx"
if nginx -t 2>&1 | grep -q successful; then
  nginx -s reload && echo "   已重载"
else
  echo "   Nginx 校验失败，回滚配置"
  mv "$BK/removed-config/dream-space.vip.conf" /www/server/panel/vhost/nginx/ 2>/dev/null
  exit 1
fi

echo "4) 删除旧站目录（$DIRBEFORE MB）"
rm -rf /www/wwwroot/dream
echo "   剩余目录：$(ls /www/wwwroot | tr '\n' ' ')"

echo "5) 保存 pm2 进程表"
pm2 save >/dev/null 2>&1 && echo "   已保存"

sleep 2
AFTER=$(df -m / | awk 'NR==2{print $3}')

echo ""
echo "================ 清理后复验 ================"
for p in /yxl /yxl/posts /yxl/moments /yxl/photowall /yxl/about /yxl/api/health /yxl/wish/; do
  printf "%-20s %s\n" "$p" $(curl -s -o /dev/null -k -m 15 -H "Host: liguijiang.com" -w "%{http_code}" "https://127.0.0.1$p")
done
echo "--- dream-space.vip 域名 ---"
curl -s -o /dev/null -k -m 10 -H "Host: dream-space.vip" -w "http状态:%{http_code}\n" https://127.0.0.1/ || true
echo ""
echo "磁盘：清理前 ${BEFORE}MB 使用 → 清理后 ${AFTER}MB 使用，释放 $((BEFORE-AFTER))MB"
df -h / | tail -1
free -m | head -2
pm2 list | grep -E "yxl-backend|yxl-frontend" | awk '{print $2, $12}'
