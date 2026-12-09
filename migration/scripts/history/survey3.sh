#!/bin/bash
echo "=== liguijiang.com.conf 剩余部分（从 /lgj 开始）==="
sed -n '/---- 个人备赛站/,$p' /www/server/panel/vhost/nginx/liguijiang.com.conf
echo
echo "=== MySQL 数据库与体积 ==="
mysql -uroot -e "show databases;" 2>/dev/null || mysql -e "show databases;" 2>/dev/null || echo "需密码"
mysql -uroot -e "select table_schema, round(sum(data_length+index_length)/1024/1024,1) as mb, count(*) tbls from information_schema.tables group by table_schema order by mb desc;" 2>/dev/null
echo
echo "=== dream 后端 .env 的键名（不显示值）==="
for f in $(find /www/wwwroot/dream -maxdepth 3 -name ".env" -o -maxdepth 3 -name ".env.local" 2>/dev/null); do echo "--- $f"; sed -E 's/=.*/=<hidden>/' "$f" | head -20; done
echo
echo "=== 前端构建产物 ==="
for d in /www/wwwroot/dream/Kirameku-main /www/wwwroot/dream/Dream-Space/Kirameku /www/wwwroot/dream/Kirameku; do
  echo "--- $d"; ls "$d" 2>/dev/null | head -12; echo -n "node_modules: "; [ -d "$d/node_modules" ] && du -sh "$d/node_modules" 2>/dev/null | cut -f1 || echo none
  echo -n ".next: "; [ -d "$d/.next" ] && du -sh "$d/.next" 2>/dev/null | cut -f1 || echo none
done
echo
echo "=== pm2 各进程脚本路径 ==="
pm2 jlist 2>/dev/null | python3 -c "
import sys,json
try:
    d=json.load(sys.stdin)
    for p in d:
        e=p.get('pm2_env',{})
        print(p.get('name'), '|', e.get('pm_cwd'), '|', e.get('pm_exec_path'), '|', e.get('status'))
except Exception as ex:
    print('parse fail', ex)
"
echo
echo "=== 8010 与 8000 服务识别 ==="
curl -s -m 3 http://127.0.0.1:8000/api/health; echo
curl -s -m 3 -o /dev/null -w "8010:%{http_code}\n" http://127.0.0.1:8010/
echo
echo "=== 站点 curl 自检 ==="
curl -s -o /dev/null -w "dream-space.vip:%{http_code}\n" -H "Host: dream-space.vip" http://127.0.0.1/
curl -s -o /dev/null -w "liguijiang.com/yxl:%{http_code}\n" -H "Host: liguijiang.com" http://127.0.0.1/yxl/
