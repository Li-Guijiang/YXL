#!/bin/bash
set -uo pipefail
cd /www/wwwroot/yxl/Kirameku

python3 - <<'PY'
import io, re, sys

# ---------- 1. siteConfig：头像与音乐 ----------
p = "siteConfig.ts"
s = io.open(p, encoding="utf-8").read()
s2 = s.replace('avatarUrl: "/yxl/images/yxl-avatar.jpg"', 'avatarUrl: "/yxl/images/avatar-yxl.jpg"')
s2 = s2.replace('cloudMusicPlaylistId: ""', 'cloudMusicPlaylistId: "17943739323"')
if s2 != s:
    io.open(p, "w", encoding="utf-8").write(s2)
    print("siteConfig 已更新：头像 + 歌单")
else:
    print("siteConfig 未匹配到目标字符串，请检查")

# ---------- 2. 说说页头像 ----------
p = "app/moments/page.tsx"
s = io.open(p, encoding="utf-8").read()
n = s.count('/yxl/images/liguijiagn.jpg')
s = s.replace('/yxl/images/liguijiagn.jpg', '/yxl/images/avatar-yxl.jpg')
io.open(p, "w", encoding="utf-8").write(s)
print("moments 头像替换 %d 处" % n)

# ---------- 3. 关于页：删除微信群二维码整块 ----------
p = "app/about/page.tsx"
s = io.open(p, encoding="utf-8").read()
marker = "{/* 微信群二维码 */}"
i = s.find(marker)
if i == -1:
    print("about 未找到微信群模块")
else:
    # 从注释标记开始，向后做 <div> 标签配平，删除整个区块
    j = s.find("<div", i)
    depth = 0
    k = j
    while k < len(s):
        m = re.compile(r"<div\b|</div>").search(s, k)
        if not m:
            break
        if m.group(0) == "</div>":
            depth -= 1
            if depth == 0:
                k = m.end()
                break
        else:
            depth += 1
        k = m.end()
    # 连同该行前的空行一起删除
    start = s.rfind("\n", 0, i)
    s = s[:start] + s[k:]
    io.open(p, "w", encoding="utf-8").write(s)
    print("about 微信群模块已删除（%d 字符）" % (k - start))

PY

echo "=== 校验 ==="
grep -n "avatarUrl\|cloudMusicPlaylistId" siteConfig.ts
echo "--- 残留检查 ---"
grep -rn "微信群\|wechat-group\|liguijiagn" app components siteConfig.ts 2>/dev/null | head -5 || echo "  无残留"
echo "--- about 尾部结构 ---"
sed -n "/dangerouslySetInnerHTML/,+6p" app/about/page.tsx | head -10
node -e "1" 2>/dev/null
echo "--- 头像文件 ---"
ls -l public/images/avatar-yxl.jpg public/images/liguijiagn.jpg 2>/dev/null | awk '{print $5, $9}'
