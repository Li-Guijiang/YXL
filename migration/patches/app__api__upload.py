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

router = APIRouter(prefix="/api/upload", tags=["上传"])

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
        raise HTTPException(400, f"不支持的文件类型: {file.content_type}")

    content = await file.read()
    if len(content) > MAX_SIZE:
        raise HTTPException(400, "文件大小不能超过 10MB")

    # 检测方向
    orientation = "landscape"
    try:
        img = Image.open(BytesIO(content))
        w, h = img.size
        orientation = "landscape" if w >= h else "portrait"
    except Exception:
        pass

    ext = file.filename.split(".")[-1] if file.filename and "." in file.filename else "webp"
    filename = f"{uuid.uuid4().hex}.{ext}"

    # 已配置 OSS 时上传到 OSS，否则保存到本地 uploads 目录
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


# ---- 公开头像上传 ----
# 留言头像使用，独立于管理后台上传接口，不需要管理员登录。
# 强制裁剪为 256x256 WEBP 并剥离 EXIF，限制 2MB，避免被当作任意文件上传通道。

AVATAR_TYPES = {"image/jpeg", "image/png", "image/webp", "image/gif"}
AVATAR_MAX_SIZE = 2 * 1024 * 1024


@router.post("/avatar")
async def upload_avatar(file: UploadFile = File(...)):
    if file.content_type not in AVATAR_TYPES:
        raise HTTPException(400, "头像仅支持 JPG、PNG、WEBP、GIF 格式")

    content = await file.read(AVATAR_MAX_SIZE + 1)
    if len(content) > AVATAR_MAX_SIZE:
        raise HTTPException(400, "头像大小不能超过 2MB")

    try:
        img = Image.open(BytesIO(content))
        img = ImageOps.exif_transpose(img).convert("RGB")
    except Exception:
        raise HTTPException(400, "无法识别图片内容")

    # 居中正方形裁剪，再缩放到 256x256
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


# ---- 公开留言图片上传 ----
# 留言配图使用，不需要管理员登录。限制 8MB，等比缩放到最长边 1600px，
# 统一转 WEBP 并剥离 EXIF，避免原图方向异常与超大文件占用。

MESSAGE_IMAGE_TYPES = {"image/jpeg", "image/png", "image/webp", "image/gif"}
MESSAGE_IMAGE_MAX_SIZE = 8 * 1024 * 1024
MESSAGE_IMAGE_MAX_SIDE = 1600


@router.post("/message-image")
async def upload_message_image(file: UploadFile = File(...)):
    if file.content_type not in MESSAGE_IMAGE_TYPES:
        raise HTTPException(400, "留言图片仅支持 JPG、PNG、WEBP、GIF 格式")

    content = await file.read(MESSAGE_IMAGE_MAX_SIZE + 1)
    if len(content) > MESSAGE_IMAGE_MAX_SIZE:
        raise HTTPException(400, "留言图片大小不能超过 8MB")

    try:
        img = Image.open(BytesIO(content))
        img = ImageOps.exif_transpose(img).convert("RGB")
    except Exception:
        raise HTTPException(400, "无法识别图片内容")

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


# ---- 照片墙相册图片上传 ----
# 仅照片墙管理员 Cookie 会话可调用；保留原始比例，最长边 2400px，输出 WEBP。

ALBUM_IMAGE_TYPES = {"image/jpeg", "image/png", "image/webp", "image/gif"}
ALBUM_IMAGE_MAX_SIZE = 12 * 1024 * 1024
ALBUM_IMAGE_MAX_SIDE = 2400


@router.post("/album-photo")
async def upload_album_photo(
    file: UploadFile = File(...),
    _: dict = Depends(get_photo_admin),
):
    if file.content_type not in ALBUM_IMAGE_TYPES:
        raise HTTPException(400, "相册图片仅支持 JPG、PNG、WEBP、GIF 格式")

    content = await file.read(ALBUM_IMAGE_MAX_SIZE + 1)
    if len(content) > ALBUM_IMAGE_MAX_SIZE:
        raise HTTPException(400, "单张照片不能超过 12MB")

    try:
        img = Image.open(BytesIO(content))
        img = ImageOps.exif_transpose(img).convert("RGB")
    except Exception:
        raise HTTPException(400, "无法识别图片内容")

    w, h = img.size
    longest = max(w, h)
    if longest > ALBUM_IMAGE_MAX_SIDE:
        ratio = ALBUM_IMAGE_MAX_SIDE / longest
        img = img.resize((max(1, round(w * ratio)), max(1, round(h * ratio))))

    orientation = "landscape" if w >= h else "portrait"
    filename = f"photo_{uuid.uuid4().hex}.webp"
    out = BytesIO()
    img.save(out, format="WEBP", quality=88, method=5)
    data = out.getvalue()

    if _oss_configured():
        oss_key = f"{OSS_PREFIX}{filename}"
        _get_bucket().put_object(oss_key, data)
        url = f"{OSS_CUSTOM_DOMAIN}/{oss_key}"
    else:
        UPLOADS_DIR.mkdir(parents=True, exist_ok=True)
        (UPLOADS_DIR / filename).write_bytes(data)
        url = f"/yxl/uploads/{filename}"

    return {"url": url, "orientation": orientation}
