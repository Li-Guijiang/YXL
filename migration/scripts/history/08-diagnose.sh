#!/bin/bash
echo "=== 进程 ==="
pm2 list 2>/dev/null | grep -E "yxl-|dream-" | awk '{print $2, $4, $10, $12}'
echo "=== 端口 ==="
ss -lntp 2>/dev/null | grep -E ":3001|:8000" | awk '{print $4}'
echo "=== 站点 ==="
curl -s -o /dev/null -k -m 10 -H "Host: liguijiang.com" -w "yxl:%{http_code}\n" https://127.0.0.1/yxl
curl -s -m 8 http://127.0.0.1:8000/api/health; echo
echo "=== 磁盘/内存 ==="
df -h / | tail -1; free -m | head -2

cd /www/wwwroot/yxl/Kirameku
echo "=== 绕过统一客户端的 /api 调用 ==="
grep -rn '/api/' app components --include=*.tsx --include=*.ts 2>/dev/null | grep -v '^app/api/' | grep -E 'fetch\(' | head -12
echo "=== site-config 引用 ==="
grep -rn 'site-config' app components lib 2>/dev/null | grep -v '^app/api/' | head -6
echo "=== 被误加前缀的 Link ==="
grep -rn 'href="/yxl' app components --include=*.tsx | head -10
