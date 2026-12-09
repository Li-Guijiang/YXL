#!/bin/bash
# 数据库查询助手：bash /root/dbq.sh "select ..."
ENV=/www/wwwroot/yxl/Kirameku-backend/.env
URL=$(grep -m1 '^DATABASE_URL' "$ENV" | cut -d= -f2-)
U=$(echo "$URL" | sed -E 's#^[a-z+]+://([^:]+):.*#\1#')
P=$(echo "$URL" | sed -E 's#^[a-z+]+://[^:]+:([^@]+)@.*#\1#')
D=$(echo "$URL" | sed -E 's#.*/([^/?]+)(\?.*)?$#\1#')
exec mysql -u"$U" -p"$P" --default-character-set=utf8mb4 "$D" -N -e "$1"
