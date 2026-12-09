#!/bin/bash
cd /www/wwwroot/yxl/Kirameku
echo "=== 1. 头像引用点 ==="
grep -rn "avatarUrl\|liguijiagn\|avatar" app components siteConfig.ts --include=*.tsx --include=*.ts 2>/dev/null | grep -v node_modules | head -20
echo
echo "=== 2. 微信群模块 ==="
grep -rn "微信群\|扫码\|二维码\|wechat-group\|群聊" app components --include=*.tsx 2>/dev/null | head -12
echo
echo "=== 3. 音乐配置 ==="
grep -n "cloudMusic" siteConfig.ts
echo "--- 音乐页面数据源 ---"
grep -rn "cloudMusicPlaylistId\|cloudMusicIds" app components --include=*.tsx 2>/dev/null | head -8
echo
echo "=== 4. 留言页实现 ==="
ls app/messages/
grep -rn "api/messages\|api/chatters" app/messages app/api --include=*.tsx --include=*.ts 2>/dev/null | head -10
echo
echo "=== 5. 后端用户与登录 ==="
bash /root/dbq.sh 'select id,username,left(avatar,40),left(email,30),is_active from user;'
echo "--- 认证接口 ---"
grep -rn "auth\|login" /www/wwwroot/yxl/Kirameku-backend/app/api/*.py 2>/dev/null | grep -i "router\|prefix" | head -6
echo
echo "=== 6. admin 构建状态 ==="
ls /www/wwwroot/yxl/Kirameku-backend/admin | head -8
ls -d /www/wwwroot/yxl/Kirameku-backend/admin/node_modules 2>/dev/null || echo "admin 无 node_modules"
ls -d /www/wwwroot/yxl/Kirameku-backend/admin/dist 2>/dev/null || echo "admin 无 dist"
