from datetime import datetime
from typing import Optional
from pydantic import BaseModel, Field


class NoticeMessageCreate(BaseModel):
    nickname: str = Field(default="", max_length=20)
    content: str = Field(min_length=1, max_length=120)


class NoticeMessageOut(BaseModel):
    id: int
    nickname: str
    content: str
    created_at: datetime
