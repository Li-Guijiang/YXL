from datetime import datetime
from typing import Optional
from sqlmodel import SQLModel, Field
from sqlalchemy import Text


class NoticeMessage(SQLModel, table=True):
    """开发者公告专属留言：独立于普通留言板，只有公告弹窗使用。"""

    __tablename__ = "notice_message"

    id: Optional[int] = Field(default=None, primary_key=True)
    nickname: str = Field(default="", max_length=20)
    content: str = Field(sa_type=Text)
    ip: str = Field(default="", max_length=45)
    status: str = Field(default="approved", max_length=20, index=True)
    created_at: datetime = Field(default_factory=datetime.now)
