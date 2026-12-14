from datetime import datetime, timedelta

from fastapi import HTTPException
from sqlmodel import Session, select

from app.models import NoticeMessage
from app.schemas import NoticeMessageCreate

# 同一 IP 两次留言的最小间隔（秒）与每天上限，避免被刷屏
RATE_LIMIT_SECONDS = 6
DAILY_LIMIT_PER_IP = 40


def _to_dict(msg: NoticeMessage) -> dict:
    return {
        "id": msg.id,
        "nickname": msg.nickname or "路过的旅人",
        "content": msg.content,
        "created_at": msg.created_at,
    }


def list_notice_messages(session: Session, limit: int = 30) -> list[dict]:
    q = (
        select(NoticeMessage)
        .where(NoticeMessage.status == "approved")
        .order_by(NoticeMessage.created_at.desc())
        .limit(limit)
    )
    return [_to_dict(msg) for msg in session.exec(q).all()]


def count_notice_messages(session: Session) -> int:
    q = select(NoticeMessage).where(NoticeMessage.status == "approved")
    return len(list(session.exec(q).all()))


def create_notice_message(session: Session, data: NoticeMessageCreate, ip: str = "") -> dict:
    content = (data.content or "").strip()
    nickname = (data.nickname or "").strip()[:20]
    if not content:
        raise HTTPException(400, "留言内容不能为空")
    if len(content) > 120:
        raise HTTPException(400, "留言最多 120 个字")

    now = datetime.now()
    if ip:
        recent = session.exec(
            select(NoticeMessage)
            .where(NoticeMessage.ip == ip)
            .where(NoticeMessage.created_at > now - timedelta(seconds=RATE_LIMIT_SECONDS))
            .order_by(NoticeMessage.created_at.desc())
        ).first()
        if recent:
            raise HTTPException(429, "留言太快啦，休息几秒再来～")
        day_count = len(
            list(
                session.exec(
                    select(NoticeMessage)
                    .where(NoticeMessage.ip == ip)
                    .where(NoticeMessage.created_at > now - timedelta(days=1))
                ).all()
            )
        )
        if day_count >= DAILY_LIMIT_PER_IP:
            raise HTTPException(429, "今天留言有点多啦，明天再来吧～")

    msg = NoticeMessage(content=content, nickname=nickname or "路过的旅人", ip=ip)
    session.add(msg)
    session.commit()
    session.refresh(msg)
    return _to_dict(msg)
