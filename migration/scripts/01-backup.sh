#!/bin/bash
set -euo pipefail

SRC=/www/wwwroot/dream/Dream-Space
TS=$(date +%Y%m%d-%H%M%S)
BK=/www/backup/yxl-migrate/$TS
mkdir -p "$BK"

echo "备份目录：$BK"

# 1) 数据库（连接信息从后端 .env 读取，不回显密码）
ENV="$SRC/Kirameku-backend/.env"
URL=$(grep -m1 '^DATABASE_URL' "$ENV" | cut -d= -f2-)
DBUSER=$(echo "$URL" | sed -E 's#^[a-z+]+://([^:]+):.*#\1#')
DBPASS=$(echo "$URL" | sed -E 's#^[a-z+]+://[^:]+:([^@]+)@.*#\1#')
DBNAME=$(echo "$URL" | sed -E 's#.*/([^/?]+)(\?.*)?$#\1#')
echo "数据库：$DBNAME  用户：$DBUSER"
mysqldump -u"$DBUSER" -p"$DBPASS" --single-transaction --quick --routines --triggers \
  --default-character-set=utf8mb4 "$DBNAME" 2>/dev/null | gzip -6 > "$BK/db-$DBNAME.sql.gz"
echo "数据库备份：$(du -h "$BK/db-$DBNAME.sql.gz" | cut -f1)"

# 2) 前端源码与静态资源（排除 node_modules 与构建产物）
tar czf "$BK/kirameku-src.tar.gz" -C "$SRC" \
  --exclude='Kirameku/node_modules' --exclude='Kirameku/.next' Kirameku 2>/dev/null
echo "前端源码备份：$(du -h "$BK/kirameku-src.tar.gz" | cut -f1)"

# 3) 后端源码与环境变量
tar czf "$BK/backend.tar.gz" -C "$SRC" \
  --exclude='__pycache__' --exclude='*.pyc' --exclude='venv' --exclude='.venv' \
  Kirameku-backend 2>/dev/null
echo "后端备份：$(du -h "$BK/backend.tar.gz" | cut -f1)"

# 4) 站点配置、进程清单、SSL 证书清单
tar czf "$BK/runtime-config.tar.gz" \
  /www/server/panel/vhost/nginx/dream-space.vip.conf \
  /www/server/panel/vhost/nginx/liguijiang.com.conf \
  /www/server/nginx/conf/nginx.conf \
  /root/.pm2/dump.pm2 2>/dev/null || true
pm2 jlist > "$BK/pm2-list.json" 2>/dev/null || true
crontab -l > "$BK/crontab.txt" 2>/dev/null || true

# 5) 校验
cd "$BK"
sha256sum ./* > SHA256SUMS
echo "---- 备份清单 ----"
ls -lh
echo "---- 空间占用 ----"
du -sh "$BK"
echo "BASELINE_DIR=$(du -sm /www/wwwroot/dream | cut -f1)MB"
echo "BASELINE_DISK=$(df -h / | tail -1)"
