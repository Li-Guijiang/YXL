from fastapi import APIRouter, Depends, HTTPException, Query, Request
from sqlmodel import Session

from app.deps import get_session
from app.schemas import NoticeMessageCreate, NoticeMessageOut
from app.services import notice_service

router = APIRouter(prefix="/api/notice-messages", tags=["公告留言"])


def _client_ip(request: Request) -> str:
    ip = request.headers.get("x-forwarded-for", "").split(",")[0].strip()
    if not ip:
        ip = request.headers.get("x-real-ip", "")
    if not ip and request.client:
        ip = request.client.host or ""
    return ip


@router.get("", response_model=list[NoticeMessageOut])
def list_notice_messages(
    limit: int = Query(30, ge=1, le=100),
    session: Session = Depends(get_session),
):
    return notice_service.list_notice_messages(session, limit)


@router.get("/count")
def notice_message_count(session: Session = Depends(get_session)):
    return {"count": notice_service.count_notice_messages(session)}


@router.post("", response_model=NoticeMessageOut)
def create_notice_message(
    data: NoticeMessageCreate,
    request: Request,
    session: Session = Depends(get_session),
):
    return notice_service.create_notice_message(session, data, _client_ip(request))
