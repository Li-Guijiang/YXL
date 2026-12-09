import re, shutil, datetime
p = '/www/server/panel/vhost/nginx/liguijiang.com.conf'
bak = p + '.bak-' + datetime.datetime.now().strftime('%Y%m%d%H%M%S')
shutil.copy2(p, bak)
s = open(p, encoding='utf-8').read()
before_nom = s.count('https://nominatim.openstreetmap.org')
s = s.replace(' https://nominatim.openstreetmap.org', '')
s = s.replace('https://api.qrserver.com;', 'https://api.qrserver.com https://registry.npmmirror.com;')
s = s.replace("script-src 'self' 'unsafe-inline' 'unsafe-eval';",
              "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://registry.npmmirror.com;")
open(p, 'w', encoding='utf-8').write(s)
print('backup:', bak)
print('removed nominatim:', before_nom, '-> remaining', s.count('nominatim'))
print('npmmirror count:', s.count('registry.npmmirror.com'))
