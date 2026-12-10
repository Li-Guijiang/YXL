import json

from sqlmodel import Session, select
from fastapi import HTTPException

from app.models import Message, GitHubUser
from app.schemas import MessageCreate


def _parse_images(raw: str | None) -> list[str]:
    if not raw:
        return []
    try:
        value = json.loads(raw)
        return [u for u in value if isinstance(u, str)][:6] if isinstance(value, list) else []
    except Exception:
        return []


def _normalize_images(images: list[str] | None) -> list[str]:
    result: list[str] = []
    for item in (images or [])[:6]:
        url = str(item).strip()
        if len(url) > 500:
            continue
        if url.startswith("/yxl/uploads/") or url.startswith("https://"):
            if url not in result:
                result.append(url)
    return result


def get_messages(
    session: Session,
    status: str | None = "approved",
    page: int = 1,
    size: int = 20,
    viewer_token: str = "",
) -> list[dict]:
    """获取留言列表（仅顶层），嵌套回复"""
    q = select(Message)
    if status:
        q = q.where(Message.status == status)
    q = q.where(Message.parent_id.is_(None))  # 只取顶层
    q = q.order_by(Message.created_at.desc())
    q = q.offset((page - 1) * size).limit(size)
    rows = list(session.exec(q).all())

    result = []
    for msg in rows:
        result.append(_message_to_dict(session, msg, viewer_token))
    return result


def get_message_count(session: Session, status: str | None = "approved") -> int:
    q = select(Message)
    if status:
        q = q.where(Message.status == status)
    q = q.where(Message.parent_id.is_(None))
    return len(list(session.exec(q).all()))


def create_message(
    session: Session,
    data: MessageCreate,
    github_user: GitHubUser | None = None,
    ip: str = "",
) -> dict:
    """创建留言：已登录用户沿用 GitHub 身份，游客使用自填昵称"""
    content = (data.content or "").strip()
    images = _normalize_images(data.images)
    if not content and not images:
        raise HTTPException(400, "留言内容或图片不能同时为空")
    if len(content) > 500:
        raise HTTPException(400, "留言内容过长")
    nickname = (data.nickname or "").strip()[:20]
    avatar = (data.avatar or "").strip()[:500]
    owner_token = (data.owner_token or "").strip()[:64]
    if owner_token and not all(c in "0123456789abcdefABCDEF-" for c in owner_token):
        raise HTTPException(400, "设备标识格式错误")

    # 如果是回复，检查父留言是否存在
    if data.parent_id:
        parent = session.get(Message, data.parent_id)
        if not parent:
            raise HTTPException(404, "被回复的留言不存在")

    msg = Message(
        github_user_id=github_user.id if github_user else None,
        parent_id=data.parent_id,
        content=content,
        nickname=nickname or ("访客" if not github_user else ""),
        avatar=avatar,
        owner_token=owner_token,
        ip=ip,
        images=json.dumps(images, ensure_ascii=False),
    )
    session.add(msg)
    session.commit()
    session.refresh(msg)
    return _message_to_dict(session, msg)


def update_message_status(session: Session, msg_id: int, status: str) -> dict:
    msg = session.get(Message, msg_id)
    if not msg:
        raise HTTPException(404, "留言不存在")
    msg.status = status
    session.add(msg)
    session.commit()
    session.refresh(msg)
    return _message_to_dict(session, msg)


def delete_message(
    session: Session,
    msg_id: int,
    viewer_token: str = "",
    is_admin: bool = False,
):
    msg = session.get(Message, msg_id)
    if not msg:
        raise HTTPException(404, "留言不存在")
    if not is_admin:
        if not viewer_token or msg.owner_token != viewer_token:
            raise HTTPException(403, "只能删除本设备发布的留言")
        # 只删除本设备发布的回复
    session.delete(msg)
    session.commit()


def toggle_like(session: Session, msg_id: int, unlike: bool = False) -> dict:
    msg = session.get(Message, msg_id)
    if not msg:
        raise HTTPException(404, "留言不存在")
    msg.likes = max(0, msg.likes + (-1 if unlike else 1))
    session.add(msg)
    session.commit()
    session.refresh(msg)
    return _message_to_dict(session, msg)


def _message_to_dict(session: Session, msg: Message, viewer_token: str = "") -> dict:
    """将 Message 转为带 github_user 和 replies 的字典"""
    gh_user = session.get(GitHubUser, msg.github_user_id) if msg.github_user_id else None

    # 获取回复
    replies_q = (
        select(Message)
        .where(Message.parent_id == msg.id)
        .where(Message.status == "approved")
        .order_by(Message.created_at.asc())
    )
    replies = list(session.exec(replies_q).all())

    return {
        "id": msg.id,
        "github_user_id": msg.github_user_id,
        "parent_id": msg.parent_id,
        "content": msg.content,
        "nickname": msg.nickname or (gh_user.login if gh_user else "访客"),
        "avatar": msg.avatar or (gh_user.avatar if gh_user else ""),
        "is_owner": bool(viewer_token and msg.owner_token == viewer_token),
        "images": _parse_images(getattr(msg, "images", "")),
        "ip": msg.ip,
        "status": msg.status,
        "likes": msg.likes,
        "created_at": msg.created_at,
        "github_user": {
            "id": gh_user.id,
            "login": gh_user.login,
            "avatar": gh_user.avatar,
            "bio": gh_user.bio,
        } if gh_user else None,
        "replies": [_message_to_dict(session, r, viewer_token) for r in replies],
    }
