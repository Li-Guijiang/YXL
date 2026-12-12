#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""ä¸ºå·²å­˜åœ¨ç…§ç‰‡è¡¥é½ç¼©ç•¥å›¾ï¼ˆç½‘æ ¼/å°é¢ç”¨ï¼‰ã€‚

- ç›¸å†Œä¸Šä¼ ç›®å½•ï¼š/www/wwwroot/yxl/Kirameku-backend/uploads/photo_*.webp
  â†’ ç”Ÿæˆ 720p WEBP ç¼©ç•¥å›¾ _t.webpï¼›åŽŸå›¾ >1600px æ—¶å†ç”Ÿæˆ 1600p ä¸­å›¾ _m.webp
- å†…ç½®å›¾é›†ï¼š/www/wwwroot/yxl/Kirameku/public/images/yxl/yxl-NN.jpg
  â†’ ç”Ÿæˆ 720p WEBP ç¼©ç•¥å›¾ _t.webpï¼ˆç¯ç®±ä»ç”¨åŽŸå›¾ï¼‰ï¼Œå¹¶æ¸…ç†åŽ†å² JPG ç¼©ç•¥å›¾

åœ¨æœåŠ¡å™¨ä¸Šä½¿ç”¨åŽç«¯ venv çš„ Python è¿è¡Œï¼ˆéœ€è¦ Pillowï¼‰ï¼š
  /www/wwwroot/yxl/venv/bin/python /root/70-gen-photo-thumbs.py
"""
import re
from pathlib import Path

from PIL import Image, ImageOps

UPLOADS = Path("/www/wwwroot/yxl/Kirameku-backend/uploads")
PUBLIC = Path("/www/wwwroot/yxl/Kirameku/public/images/yxl")
RESAMPLE = getattr(Image, "Resampling", Image).LANCZOS


def load(src: Path) -> Image.Image:
    img = Image.open(src)
    return ImageOps.exif_transpose(img).convert("RGB")


def resize(img: Image.Image, max_side: int) -> tuple[Image.Image, bool]:
    w, h = img.size
    longest = max(w, h)
    if longest <= max_side:
        return img, False
    ratio = max_side / longest
    return img.resize((max(1, round(w * ratio)), max(1, round(h * ratio))), RESAMPLE), True


def save_webp(img: Image.Image, dst: Path, quality: int) -> None:
    img.save(dst, format="WEBP", quality=quality, method=6)


def main() -> None:
    clean_jpg = 0
    # æ¸…ç†æ—©æœŸç”Ÿæˆçš„ JPG ç¼©ç•¥å›¾ï¼ˆä½“ç§¯åå¤§ï¼Œå·²æ”¹ç”¨ WEBPï¼‰
    for f in PUBLIC.glob("yxl-*_t.jpg"):
        f.unlink()
        clean_jpg += 1
    for f in PUBLIC.glob("yxl-*_m.jpg"):
        f.unlink()
        clean_jpg += 1

    uploads = [f for f in sorted(UPLOADS.glob("photo_*.webp"))
               if not re.search(r"_[tm]\.webp$", f.name)]
    builtin = [f for f in sorted(PUBLIC.iterdir())
               if f.is_file() and re.fullmatch(r"yxl-\d+\.(jpe?g|png)", f.name, re.I)]

    made = []
    for src in uploads:
        img = load(src)
        thumb, _ = resize(img, 560)
        dst = src.with_name(src.stem + "_t.webp")
        save_webp(thumb, dst, 74)
        made.append(dst)
        mid, resized = resize(img, 1600)
        if resized:
            dst_m = src.with_name(src.stem + "_m.webp")
            save_webp(mid, dst_m, 84)
            made.append(dst_m)

    for src in builtin:
        img = load(src)
        thumb, _ = resize(img, 520)
        dst = src.with_name(src.stem + "_t.webp")
        save_webp(thumb, dst, 70)
        made.append(dst)

    total = 0
    for p in made:
        size = p.stat().st_size
        total += size
        w, h = Image.open(p).size
        print(f"OK  {p.name:<44} {w}x{h}  {size/1024:.1f}KB")

    print(f"\nå®Œæˆï¼šç”Ÿæˆ {len(made)} ä¸ªç¼©ç•¥å›¾ï¼Œæ¸…ç† {clean_jpg} ä¸ªåŽ†å² JPGï¼Œå…± {total/1048576:.2f} MB")


if __name__ == "__main__":
    main()

