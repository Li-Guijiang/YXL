from datetime import datetime
from typing import Optional
from sqlmodel import SQLModel, Field
from sqlalchemy import Text


class Message(SQLModel, table=True):
    __tablename__ = "message"

    id: Optional[int] = Field(default=None, primary_key=True)
    github_user_id: Optional[int] = Field(default=None, foreign_key="github_user.id", index=True)
    parent_id: Optional[int] = Field(default=None, foreign_key="message.id", index=True)
    content: str = Field(sa_type=Text)
    nickname: str = Field(default="", max_length=50)
    avatar: str = Field(default="", max_length=500)
    owner_token: str = Field(default="", max_length=64, index=True)
    # 留言图片地址列表，以 JSON 字符串存储；上传接口只返回 /yxl/uploads/... 或已配置的对象存储地址
    images: str = Field(default="", max_length=2000)
    ip: str = Field(default="", max_length=45)
    status: str = Field(default="approved", max_length=20, index=True)
    likes: int = Field(default=0)
    created_at: datetime = Field(default_factory=datetime.now)
