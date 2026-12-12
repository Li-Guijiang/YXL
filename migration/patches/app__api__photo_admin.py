from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from sqlmodel import Session, select

from app.config import PHOTO_ADMIN_USERNAME
from app.database import get_session
from app.models.photo_admin_session import PhotoAdminSession
from app.schemas.photo_admin import PhotoAdminLogin
from app.utils.photo_admin_auth import (
    _check_rate_limit,
    _client_ip,
    _record_failure,
    authenticate,
    clear_session_cookie,
    create_session,
    get_photo_admin,
    resolve_session,
    set_session_cookie,
)

router = APIRouter(prefix="/api/photo-admin", tags=["照片墙管理"])


def _session_dict(record: PhotoAdminSession, current_id: int | None) -> dict:
    return {
        "id": record.id,
        "device_label": record.device_label,
        "ip": record.ip,
        "created_at": record.created_at,
        "last_seen_at": record.last_seen_at,
        "expires_at": record.expires_at,
        "is_current": record.id == current_id,
    }


@router.post("/login")
def login(
    data: PhotoAdminLogin,
    request: Request,
    response: Response,
    session: Session = Depends(get_session),
):
    ip = _client_ip(request)
    _check_rate_limit(ip)
    if not authenticate(data.username.strip(), data.password):
        _record_failure(ip)
        raise HTTPException(401, "账号或密码错误")

    token, record = create_session(session, request, data.remember)
    set_session_cookie(response, token, data.remember)
    return {
        "ok": True,
        "admin": {"username": PHOTO_ADMIN_USERNAME, "display_name": PHOTO_ADMIN_USERNAME},
        "session": _session_dict(record, record.id),
    }


@router.get("/me")
def me(request: Request, session: Session = Depends(get_session)):
    record, _ = resolve_session(request, session)
    if not record:
        return {"authenticated": False, "admin": None, "session": None}
    return {
        "authenticated": True,
        "admin": {"username": record.username, "display_name": record.username},
        "session": _session_dict(record, record.id),
    }


@router.post("/logout")
def logout(
    request: Request,
    response: Response,
    session: Session = Depends(get_session),
):
    record, _ = resolve_session(request, session)
    if record:
        record.revoked_at = datetime.now()
        session.add(record)
        session.commit()
    clear_session_cookie(response)
    return {"ok": True}


@router.get("/sessions")
def list_sessions(
    session: Session = Depends(get_session),
    current: PhotoAdminSession = Depends(get_photo_admin),
):
    rows = session.exec(
        select(PhotoAdminSession)
        .where(PhotoAdminSession.username == current.username)
        .where(PhotoAdminSession.revoked_at.is_(None))
        .where(PhotoAdminSession.expires_at > datetime.now())
        .order_by(PhotoAdminSession.last_seen_at.desc())
    ).all()
    return [_session_dict(r, current.id) for r in rows]


@router.delete("/sessions/{session_id}")
def revoke_session(
    session_id: int,
    response: Response,
    session: Session = Depends(get_session),
    current: PhotoAdminSession = Depends(get_photo_admin),
):
    record = session.get(PhotoAdminSession, session_id)
    if not record or record.username != current.username:
        raise HTTPException(404, "登录记录不存在")
    if record.revoked_at is None:
        record.revoked_at = datetime.now()
        session.add(record)
        session.commit()
    if record.id == current.id:
        clear_session_cookie(response)
    return {"ok": True, "current": record.id == current.id}


@router.post("/logout-all")
def logout_all(
    response: Response,
    session: Session = Depends(get_session),
    current: PhotoAdminSession = Depends(get_photo_admin),
):
    rows = session.exec(
        select(PhotoAdminSession)
        .where(PhotoAdminSession.username == current.username)
        .where(PhotoAdminSession.revoked_at.is_(None))
    ).all()
    now = datetime.now()
    for row in rows:
        row.revoked_at = now
        session.add(row)
    session.commit()
    clear_session_cookie(response)
    return {"ok": True, "revoked": len(rows)}
