import hashlib
import secrets
import time
from datetime import datetime, timedelta

from fastapi import Depends, Header, HTTPException, Request, Response
from sqlmodel import Session, select

from app.config import (
    PHOTO_ADMIN_PASSWORD_HASH,
    PHOTO_ADMIN_SESSION_DAYS,
    PHOTO_ADMIN_SESSION_HOURS,
    PHOTO_ADMIN_USERNAME,
)
from app.database import get_session
from app.models.photo_admin_session import PhotoAdminSession
from app.utils.auth import decode_token, verify_password

COOKIE_NAME = "yxl_photo_admin"
LOGIN_WINDOW_SECONDS = 600
LOGIN_MAX_FAILURES = 5
_FAILED_LOGINS: dict[str, list[float]] = {}


def _hash_token(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def _client_ip(request: Request) -> str:
    forwarded = request.headers.get("x-forwarded-for", "").split(",")[0].strip()
    if forwarded:
        return forwarded
    real_ip = request.headers.get("x-real-ip", "")
    return real_ip or (request.client.host if request.client else "")


def _device_label(user_agent: str) -> str:
    ua = user_agent or ""
    if "iPhone" in ua:
        device = "iPhone"
    elif "iPad" in ua:
        device = "iPad"
    elif "Android" in ua:
        device = "Android"
    elif "Windows" in ua:
        device = "Windows"
    elif "Macintosh" in ua or "Mac OS" in ua:
        device = "macOS"
    elif "Linux" in ua:
        device = "Linux"
    else:
        device = "未知设备"

    if "Edg/" in ua:
        browser = "Edge"
    elif "MicroMessenger" in ua:
        browser = "微信"
    elif "Chrome/" in ua:
        browser = "Chrome"
    elif "Safari/" in ua:
        browser = "Safari"
    elif "Firefox/" in ua:
        browser = "Firefox"
    else:
        browser = "浏览器"
    return f"{device} · {browser}"


def _check_rate_limit(ip: str) -> None:
    now = time.time()
    attempts = [t for t in _FAILED_LOGINS.get(ip, []) if now - t < LOGIN_WINDOW_SECONDS]
    _FAILED_LOGINS[ip] = attempts
    if len(attempts) >= LOGIN_MAX_FAILURES:
        raise HTTPException(429, "尝试次数过多，请 10 分钟后再试")


def _record_failure(ip: str) -> None:
    _FAILED_LOGINS.setdefault(ip, []).append(time.time())


def authenticate(username: str, password: str) -> bool:
    if not PHOTO_ADMIN_PASSWORD_HASH:
        raise HTTPException(503, "照片墙管理员尚未配置，请联系站点维护者")
    return username == PHOTO_ADMIN_USERNAME and verify_password(password, PHOTO_ADMIN_PASSWORD_HASH)


def create_session(session: Session, request: Request, remember: bool) -> tuple[str, PhotoAdminSession]:
    token = secrets.token_urlsafe(32)
    ttl = timedelta(days=PHOTO_ADMIN_SESSION_DAYS) if remember else timedelta(hours=PHOTO_ADMIN_SESSION_HOURS)
    now = datetime.now()
    record = PhotoAdminSession(
        username=PHOTO_ADMIN_USERNAME,
        token_hash=_hash_token(token),
        device_label=_device_label(request.headers.get("user-agent", "")),
        user_agent=(request.headers.get("user-agent", "") or "")[:300],
        ip=_client_ip(request),
        created_at=now,
        last_seen_at=now,
        expires_at=now + ttl,
    )
    session.add(record)
    session.commit()
    session.refresh(record)
    return token, record


def resolve_session(request: Request, session: Session) -> tuple[PhotoAdminSession | None, str]:
    token = request.cookies.get(COOKIE_NAME, "")
    if not token:
        return None, ""
    record = session.exec(
        select(PhotoAdminSession).where(PhotoAdminSession.token_hash == _hash_token(token))
    ).first()
    if not record or record.revoked_at is not None or record.expires_at <= datetime.now():
        return None, token
    if (datetime.now() - record.last_seen_at).total_seconds() > 60:
        record.last_seen_at = datetime.now()
        session.add(record)
        session.commit()
        session.refresh(record)
    return record, token


def set_session_cookie(response: Response, token: str, remember: bool) -> None:
    max_age = (PHOTO_ADMIN_SESSION_DAYS * 86400) if remember else (PHOTO_ADMIN_SESSION_HOURS * 3600)
    response.set_cookie(
        key=COOKIE_NAME,
        value=token,
        max_age=max_age,
        path="/",
        httponly=True,
        secure=True,
        samesite="lax",
    )


def clear_session_cookie(response: Response) -> None:
    response.delete_cookie(key=COOKIE_NAME, path="/", httponly=True, secure=True, samesite="lax")


def get_photo_admin(
    request: Request,
    session: Session = Depends(get_session),
) -> PhotoAdminSession:
    record, _ = resolve_session(request, session)
    if not record:
        raise HTTPException(401, "请先登录照片墙管理员")
    return record


def require_album_admin(
    request: Request,
    authorization: str | None = Header(default=None),
    session: Session = Depends(get_session),
) -> dict:
    """允许照片墙 Cookie 会话或原有 Bearer 管理员令牌编辑相册。"""
    record, _ = resolve_session(request, session)
    if record:
        return {"kind": "photo_admin", "username": record.username, "session_id": record.id}
    if authorization and authorization.startswith("Bearer "):
        try:
            payload = decode_token(authorization[7:].strip())
            return {"kind": "jwt", "username": payload.get("sub", "admin")}
        except HTTPException:
            pass
    raise HTTPException(401, "请先登录照片墙管理员")
