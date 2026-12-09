#!/bin/bash
# 关于页封面精修：
# 直接把竖图裁成极窄横幅时，页面的 object-cover 会二次裁切，只剩额头与眼睛。
# 改为「中央清晰头肩特写 + 两侧柔化背景」的宽幅构图，脸部恒定位于画面中央。
set -euo pipefail
DST=/www/wwwroot/yxl/Kirameku/public/images/9c33b42c990125ea5e9fd540845b1755.png
mkdir -p /www/backup/yxl-nginx
cp "$DST" "/www/backup/yxl-nginx/about-cover.v1.$(date +%Y%m%d-%H%M%S).png"

/www/wwwroot/yxl/venv/bin/python - <<'PY'
from PIL import Image, ImageFilter, ImageEnhance, ImageDraw
src = "/www/wwwroot/yxl/Kirameku/public/images/yxl/yxl-03.jpg"
dst = "/www/wwwroot/yxl/Kirameku/public/images/9c33b42c990125ea5e9fd540845b1755.png"
im = Image.open(src).convert("RGB")
W, H = 1400, 400

# 背景：原图 cover 放大后强模糊并压暗
scale = max(W / im.width, H / im.height)
bg = im.resize((int(im.width * scale) + 1, int(im.height * scale) + 1), Image.LANCZOS)
x = (bg.width - W) // 2
y = (bg.height - H) // 2
bg = bg.crop((x, y, x + W, y + H)).filter(ImageFilter.GaussianBlur(26))
bg = ImageEnhance.Brightness(bg).enhance(0.60)
bg = ImageEnhance.Color(bg).enhance(0.85)

# 中央特写：取头肩区域，等比放大后做羽化，避免硬边
box = (205, 315, 695, 805)          # 490x490，包含完整头部与肩部
fg = im.crop(box).resize((396, 396), Image.LANCZOS)
mask = Image.new("L", (396, 396), 0)
ImageDraw.Draw(mask).ellipse((6, 6, 390, 390), fill=255)
mask = mask.filter(ImageFilter.GaussianBlur(34))

canvas = bg.copy()
canvas.paste(fg, ((W - 396) // 2, (H - 396) // 2), mask)
canvas.save(dst, "PNG", optimize=True)
print("  生成封面 %s，源图 %s" % (canvas.size, im.size))
PY

echo "=== 验收 ==="
curl -s -k -m 20 -H 'Host: liguijiang.com' -D /tmp/cover2.hdr -o /tmp/cover2.bin \
  'https://127.0.0.1/yxl/images/9c33b42c990125ea5e9fd540845b1755.png'
grep -iE '^HTTP|^Content-Type|^Content-Length' /tmp/cover2.hdr
file /tmp/cover2.bin
