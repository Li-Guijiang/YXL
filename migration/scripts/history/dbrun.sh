#!/bin/bash
# 执行 SQL 文件：bash /root/dbrun.sh /path/to/file.sql
ENV=/www/wwwroot/dream/Dream-Space/Kirameku-backend/.env
URL=$(grep -m1 '^DATABASE_URL' "$ENV" | cut -d= -f2-)
U=$(echo "$URL" | sed -E 's#^[a-z+]+://([^:]+):.*#\1#')
P=$(echo "$URL" | sed -E 's#^[a-z+]+://[^:]+:([^@]+)@.*#\1#')
D=$(echo "$URL" | sed -E 's#.*/([^/?]+)(\?.*)?$#\1#')
exec mysql -u"$U" -p"$P" --default-character-set=utf8mb4 "$D" < "$1"
