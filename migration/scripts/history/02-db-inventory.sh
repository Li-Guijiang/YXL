#!/bin/bash
SRC=/www/wwwroot/dream/Dream-Space
ENV="$SRC/Kirameku-backend/.env"
URL=$(grep -m1 '^DATABASE_URL' "$ENV" | cut -d= -f2-)
DBUSER=$(echo "$URL" | sed -E 's#^[a-z+]+://([^:]+):.*#\1#')
DBPASS=$(echo "$URL" | sed -E 's#^[a-z+]+://[^:]+:([^@]+)@.*#\1#')
DBNAME=$(echo "$URL" | sed -E 's#.*/([^/?]+)(\?.*)?$#\1#')
M="mysql -u$DBUSER -p$DBPASS --default-character-set=utf8mb4 $DBNAME"

echo "=== 各表行数 ==="
for t in post chatter album photo project friend_link bookmark_site comment message site_config user category tag; do
  printf "%-16s " "$t"
  $M -N -e "select count(*) from \`$t\`;" 2>/dev/null || echo "-"
done
echo
echo "=== site_config 内容 ==="
$M -N -e "select \`key\`, left(value,80) from site_config;" 2>/dev/null | head -40
echo
echo "=== 文章标题 ==="
$M -N -e "select id, slug, status, left(title,40) from post limit 20;" 2>/dev/null
echo
echo "=== 说说 ==="
$M -N -e "select id, status, left(content,50) from chatter limit 10;" 2>/dev/null
echo
echo "=== 相册与图片数 ==="
$M -N -e "select id, title, photo_count from album;" 2>/dev/null
$M -N -e "select count(*) from photo;" 2>/dev/null
echo
echo "=== 表清单 ==="
$M -N -e "show tables;" 2>/dev/null | tr '\n' ' '
