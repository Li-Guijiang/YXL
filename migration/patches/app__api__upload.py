import uuid
from io import BytesIO
from pathlib import Path

import oss2
from fastapi import APIRouter, UploadFile, File, HTTPException, Depends
from PIL import Image, ImageOps

from app.deps import get_current_user
from app.utils.photo_admin_auth import get_photo_admin
from app.config import (
    OSS_ACCESS_KEY_ID,
    OSS_ACCESS_KEY_SECRET,
    OSS_BUCKET_NAME,
    OSS_ENDPOINT,
    OSS_CUSTOM_DOMAIN,
    OSS_PREFIX,
)

router = APIRouter(prefix="/api/upload", tags=["ä¸Šä¼ "])

ALLOWED_TYPES = {"image/jpeg", "image/png", "image/webp", "image/gif", "image/svg+xml"}
MAX_SIZE = 10 * 1024 * 1024  # 10MB

UPLOADS_DIR = Path(__file__).resolve().parent.parent.parent / "uploads"


def _oss_configured() -> bool:
    return bool(OSS_ACCESS_KEY_ID and OSS_ACCESS_KEY_SECRET and OSS_BUCKET_NAME and OSS_ENDPOINT)


def _get_bucket():
    auth = oss2.Auth(OSS_ACCESS_KEY_ID, OSS_ACCESS_KEY_SECRET)
    return oss2.Bucket(auth, OSS_ENDPOINT, OSS_BUCKET_NAME)


@router.post("/image")
async def upload_image(
    file: UploadFile = File(...),
    _: dict = Depends(get_current_user),
):
    if file.content_type not in ALLOWED_TYPES:
        raise HTTPException(400, f"ä¸æ”¯æŒçš„æ–‡ä»¶ç±»åž‹: {file.content_type}")

    content = await file.read()
    if len(content) > MAX_SIZE:
        raise HTTPException(400, "æ–‡ä»¶å¤§å°ä¸èƒ½è¶…è¿‡ 10MB")

    # æ£€æµ‹æ–¹å‘
    orientation = "landscape"
    try:
        img = Image.open(BytesIO(content))
        w, h = img.size
        orientation = "landscape" if w >= h else "portrait"
    except Exception:
        pass

    ext = file.filename.split(".")[-1] if file.filename and "." in file.filename else "webp"
    filename = f"{uuid.uuid4().hex}.{ext}"

    # å·²é…ç½® OSS æ—¶ä¸Šä¼ åˆ° OSSï¼Œå¦åˆ™ä¿å­˜åˆ°æœ¬åœ° uploads ç›®å½•
    if _oss_configured():
        oss_key = f"{OSS_PREFIX}{filename}"
        bucket = _get_bucket()
        bucket.put_object(oss_key, content)
        url = f"{OSS_CUSTOM_DOMAIN}/{oss_key}"
    else:
        UPLOADS_DIR.mkdir(parents=True, exist_ok=True)
        target = UPLOADS_DIR / filename
        target.write_bytes(content)
        url = f"/yxl/uploads/{filename}"

    return {"url": url, "orientation": orientation}


# ---- å…¬å¼€å¤´åƒä¸Šä¼  ----
# ç•™è¨€å¤´åƒä½¿ç”¨ï¼Œç‹¬ç«‹äºŽç®¡ç†åŽå°ä¸Šä¼ æŽ¥å£ï¼Œä¸éœ€è¦ç®¡ç†å‘˜ç™»å½•ã€‚
# å¼ºåˆ¶è£å‰ªä¸º 256x256 WEBP å¹¶å‰¥ç¦» EXIFï¼Œé™åˆ¶ 2MBï¼Œé¿å…è¢«å½“ä½œä»»æ„æ–‡ä»¶ä¸Šä¼ é€šé“ã€‚

AVATAR_TYPES = {"image/jpeg", "image/png", "image/webp", "image/gif"}
AVATAR_MAX_SIZE = 2 * 1024 * 1024


@router.post("/avatar")
async def upload_avatar(file: UploadFile = File(...)):
    if file.content_type not in AVATAR_TYPES:
        raise HTTPException(400, "å¤´åƒä»…æ”¯æŒ JPGã€PNGã€WEBPã€GIF æ ¼å¼")

    content = await file.read(AVATAR_MAX_SIZE + 1)
    if len(content) > AVATAR_MAX_SIZE:
        raise HTTPException(400, "å¤´åƒå¤§å°ä¸èƒ½è¶…è¿‡ 2MB")

    try:
        img = Image.open(BytesIO(content))
        img = ImageOps.exif_transpose(img).convert("RGB")
    except Exception:
        raise HTTPException(400, "æ— æ³•è¯†åˆ«å›¾ç‰‡å†…å®¹")

    # å±…ä¸­æ­£æ–¹å½¢è£å‰ªï¼Œå†ç¼©æ”¾åˆ° 256x256
    w, h = img.size
    side = min(w, h)
    left = (w - side) // 2
    top = (h - side) // 2
    img = img.crop((left, top, left + side, top + side)).resize((256, 256))

    filename = f"avatar_{uuid.uuid4().hex}.webp"
    out = BytesIO()
    img.save(out, format="WEBP", quality=82, method=5)
    data = out.getvalue()

    if _oss_configured():
        oss_key = f"{OSS_PREFIX}{filename}"
        _get_bucket().put_object(oss_key, data)
        url = f"{OSS_CUSTOM_DOMAIN}/{oss_key}"
    else:
        UPLOADS_DIR.mkdir(parents=True, exist_ok=True)
        (UPLOADS_DIR / filename).write_bytes(data)
        url = f"/yxl/uploads/{filename}"

    return {"url": url}


# ---- å…¬å¼€ç•™è¨€å›¾ç‰‡ä¸Šä¼  ----
# ç•™è¨€é…å›¾ä½¿ç”¨ï¼Œä¸éœ€è¦ç®¡ç†å‘˜ç™»å½•ã€‚é™åˆ¶ 8MBï¼Œç­‰æ¯”ç¼©æ”¾åˆ°æœ€é•¿è¾¹ 1600pxï¼Œ
# ç»Ÿä¸€è½¬ WEBP å¹¶å‰¥ç¦» EXIFï¼Œé¿å…åŽŸå›¾æ–¹å‘å¼‚å¸¸ä¸Žè¶…å¤§æ–‡ä»¶å ç”¨ã€‚

MESSAGE_IMAGE_TYPES = {"image/jpeg", "image/png", "image/webp", "image/gif"}
MESSAGE_IMAGE_MAX_SIZE = 8 * 1024 * 1024
MESSAGE_IMAGE_MAX_SIDE = 1600


@router.post("/message-image")
async def upload_message_image(file: UploadFile = File(...)):
    if file.content_type not in MESSAGE_IMAGE_TYPES:
        raise HTTPException(400, "ç•™è¨€å›¾ç‰‡ä»…æ”¯æŒ JPGã€PNGã€WEBPã€GIF æ ¼å¼")

    content = await file.read(MESSAGE_IMAGE_MAX_SIZE + 1)
    if len(content) > MESSAGE_IMAGE_MAX_SIZE:
        raise HTTPException(400, "ç•™è¨€å›¾ç‰‡å¤§å°ä¸èƒ½è¶…è¿‡ 8MB")

    try:
        img = Image.open(BytesIO(content))
        img = ImageOps.exif_transpose(img).convert("RGB")
    except Exception:
        raise HTTPException(400, "æ— æ³•è¯†åˆ«å›¾ç‰‡å†…å®¹")

    w, h = img.size
    longest = max(w, h)
    if longest > MESSAGE_IMAGE_MAX_SIDE:
        ratio = MESSAGE_IMAGE_MAX_SIDE / longest
        img = img.resize((max(1, round(w * ratio)), max(1, round(h * ratio))))

    filename = f"msg_{uuid.uuid4().hex}.webp"
    out = BytesIO()
    img.save(out, format="WEBP", quality=82, method=5)
    data = out.getvalue()

    if _oss_configured():
        oss_key = f"{OSS_PREFIX}{filename}"
        _get_bucket().put_object(oss_key, data)
        url = f"{OSS_CUSTOM_DOMAIN}/{oss_key}"
    else:
        UPLOADS_DIR.mkdir(parents=True, exist_ok=True)
        (UPLOADS_DIR / filename).write_bytes(data)
        url = f"/yxl/uploads/{filename}"

    return {"url": url}


# ---- ç…§ç‰‡å¢™ç›¸å†Œå›¾ç‰‡ä¸Šä¼  ----
# ä»…ç…§ç‰‡å¢™ç®¡ç†å‘˜ Cookie ä¼šè¯å¯è°ƒç”¨ï¼›ä¿ç•™åŽŸå§‹æ¯”ä¾‹ï¼Œæœ€é•¿è¾¹ 2400pxï¼ŒåŒæ—¶ç”Ÿæˆ
# 1600px ä¸­å›¾ï¼ˆç¯ç®±ç”¨ï¼‰ä¸Ž 720px ç¼©ç•¥å›¾ï¼ˆç½‘æ ¼/å°é¢ç”¨ï¼‰ï¼ŒæŠŠé¦–å±æµé‡é™åˆ° 1/5 å·¦å³ã€‚

ALBUM_IMAGE_TYPES = {"image/jpeg", "image/png", "image/webp", "image/gif"}
ALBUM_IMAGE_MAX_SIZE = 12 * 1024 * 1024
ALBUM_IMAGE_MAX_SIDE = 2400
ALBUM_MID_MAX_SIDE = 1600
ALBUM_THUMB_MAX_SIDE = 560

_RESAMPLE = getattr(Image, "Resampling", Image).LANCZOS


def _album_webp_bytes(img: Image.Image, max_side: int, quality: int) -> bytes:
    """æŒ‰æœ€é•¿è¾¹é™åˆ¶ç¼©æ”¾å¹¶è¾“å‡º WEBPï¼Œä¿æŒåŽŸæ¯”ä¾‹ã€‚"""
    copy = img.copy()
    w, h = copy.size
    longest = max(w, h)
    if longest > max_side:
        ratio = max_side / longest
        copy = copy.resize((max(1, round(w * ratio)), max(1, round(h * ratio))), _RESAMPLE)
    out = BytesIO()
    copy.save(out, format="WEBP", quality=quality, method=6)
    return out.getvalue()


def _store_upload(filename: str, data: bytes) -> str:
    if _oss_configured():
        oss_key = f"{OSS_PREFIX}{filename}"
        _get_bucket().put_object(oss_key, data)
        return f"{OSS_CUSTOM_DOMAIN}/{oss_key}"
    UPLOADS_DIR.mkdir(parents=True, exist_ok=True)
    (UPLOADS_DIR / filename).write_bytes(data)
    return f"/yxl/uploads/{filename}"


@router.post("/album-photo")
async def upload_album_photo(
    file: UploadFile = File(...),
    _: dict = Depends(get_photo_admin),
):
    if file.content_type not in ALBUM_IMAGE_TYPES:
        raise HTTPException(400, "ç›¸å†Œå›¾ç‰‡ä»…æ”¯æŒ JPGã€PNGã€WEBPã€GIF æ ¼å¼")

    content = await file.read(ALBUM_IMAGE_MAX_SIZE + 1)
    if len(content) > ALBUM_IMAGE_MAX_SIZE:
        raise HTTPException(400, "å•å¼ ç…§ç‰‡ä¸èƒ½è¶…è¿‡ 12MB")

    try:
        img = Image.open(BytesIO(content))
        img = ImageOps.exif_transpose(img).convert("RGB")
    except Exception:
        raise HTTPException(400, "æ— æ³•è¯†åˆ«å›¾ç‰‡å†…å®¹")

    w, h = img.size
    orientation = "landscape" if w >= h else "portrait"
    stem = f"photo_{uuid.uuid4().hex}"

    url = _store_upload(f"{stem}.webp", _album_webp_bytes(img, ALBUM_IMAGE_MAX_SIDE, 88))
    thumb = _store_upload(f"{stem}_t.webp", _album_webp_bytes(img, ALBUM_THUMB_MAX_SIDE, 74))
    # åŽŸå›¾è¶³å¤Ÿå°çš„æ—¶å€™ä¸é‡å¤ç”Ÿæˆä¸­å›¾ï¼Œç›´æŽ¥ç”¨åŽŸå›¾ç»™ç¯ç®±ï¼Œçœä¸€æ¬¡ç¼–ç ä¸Ž 1 ä»½å­˜å‚¨
    if max(w, h) > ALBUM_MID_MAX_SIDE:
        mid = _store_upload(f"{stem}_m.webp", _album_webp_bytes(img, ALBUM_MID_MAX_SIDE, 84))
    else:
        mid = url

    return {
        "url": url,
        "mid": mid,
        "thumb": thumb,
        "orientation": orientation,
    }

