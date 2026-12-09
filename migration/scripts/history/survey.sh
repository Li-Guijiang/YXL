#!/bin/bash
# 服务器只读盘点
echo "=== OS ==="
head -3 /etc/os-release
echo "=== 内核/架构 ==="
uname -r; uname -m
echo "=== 磁盘 ==="
df -h / | tail -2
echo "=== 内存 ==="
free -h | head -2
echo "=== wwwroot ==="
ls -la /www/wwwroot 2>/dev/null
echo "=== 工具链 ==="
echo -n "node: "; node -v 2>/dev/null || echo none
echo -n "npm: "; npm -v 2>/dev/null || echo none
echo -n "pnpm: "; (pnpm -v 2>/dev/null || echo none)
echo -n "python3: "; python3 -V 2>/dev/null || echo none
echo -n "pm2: "; (which pm2 2>/dev/null || echo none)
echo -n "mysql: "; mysql --version 2>/dev/null || echo none
echo -n "psql: "; psql --version 2>/dev/null || echo none
echo "=== pm2 进程 ==="
pm2 list 2>/dev/null | head -20
echo "=== docker ==="
docker ps --format "{{.Names}} | {{.Image}} | {{.Ports}}" 2>/dev/null | head -10
echo "=== 监听端口 ==="
ss -lntp 2>/dev/null | grep LISTEN | head -30
echo "=== nginx 站点配置 ==="
ls -la /www/server/panel/vhost/nginx/ 2>/dev/null
echo "=== nginx 主配置 include ==="
grep -n "include" /www/server/nginx/conf/nginx.conf 2>/dev/null | head
echo "=== 服务状态 ==="
for s in nginx mysqld mysql mariadb redis; do printf "%s: " "$s"; systemctl is-active "$s" 2>/dev/null || echo -; done
echo "=== 磁盘占用 TOP ==="
du -sh /www/wwwroot/* 2>/dev/null | sort -rh | head -10
