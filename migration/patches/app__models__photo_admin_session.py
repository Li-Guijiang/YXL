from datetime import datetime
from typing import Optional
from sqlmodel import SQLModel, Field


class PhotoAdminSession(SQLModel, table=True):
    """照片墙管理员登录会话。

    数据库只保存令牌的 SHA-256 摘要，浏览器持有原始随机令牌（HttpOnly Cookie）。
    撤销某条记录即可让对应设备立即失效。
    """

    __tablename__ = "photo_admin_session"

    id: Optional[int] = Field(default=None, primary_key=True)
    username: str = Field(max_length=50, index=True)
    token_hash: str = Field(max_length=64, unique=True, index=True)
    device_label: str = Field(default="", max_length=120)
    user_agent: str = Field(default="", max_length=300)
    ip: str = Field(default="", max_length=45)
    created_at: datetime = Field(default_factory=datetime.now)
    last_seen_at: datetime = Field(default_factory=datetime.now)
    expires_at: datetime = Field(default_factory=datetime.now)
    revoked_at: Optional[datetime] = Field(default=None)
