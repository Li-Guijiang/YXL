#!/bin/bash
set -uo pipefail
# 口令须通过环境变量 ADMIN_PASS 注入，脚本内不保存任何明文口令。
: "${ADMIN_PASS:?请先设置 ADMIN_PASS 环境变量}"

echo "=== 1. 生成口令哈希 ==="
HASH=$(ADMIN_PASS="$ADMIN_PASS" /www/wwwroot/yxl/venv/bin/python3 -c "import os,bcrypt; print(bcrypt.hashpw(os.environ['ADMIN_PASS'].encode(), bcrypt.gensalt(12)).decode())")
echo "哈希长度：${#HASH}"

echo "=== 2. 更新管理员信息 ==="
cat > /tmp/update_user.sql <<SQL
UPDATE user
   SET nickname = '杨小丽',
       avatar   = '/yxl/images/avatar-yxl.jpg',
       bio      = '记录成长与备赛的日常',
       email    = '',
       hashed_password = '$HASH',
       updated_at = NOW()
 WHERE id = 1;
SELECT id, username, nickname, avatar, is_admin FROM user;
SQL
sed -i 's#/www/wwwroot/dream/Dream-Space/Kirameku-backend/.env#/www/wwwroot/yxl/Kirameku-backend/.env#' /root/dbrun.sh
bash /root/dbrun.sh /tmp/update_user.sql

echo "=== 3. 登录测试 ==="
curl -s -m 10 -X POST http://127.0.0.1:8000/api/auth/login \
  -H "Content-Type: application/json" \
  -d "{\"username\":\"admin\",\"password\":\"$ADMIN_PASS\"}" | head -c 200
echo

echo "=== 4. 留言接口（游客发表）==="
curl -s -m 10 -X POST http://127.0.0.1:8000/api/messages \
  -H "Content-Type: application/json" \
  -d '{"nickname":"测试访客","content":"接口连通性测试","color":"blue"}' | head -c 200
echo
