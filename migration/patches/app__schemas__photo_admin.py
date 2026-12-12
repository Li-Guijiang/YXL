from datetime import datetime
from pydantic import BaseModel


class PhotoAdminLogin(BaseModel):
    username: str
    password: str
    remember: bool = True


class PhotoAdminInfo(BaseModel):
    username: str
    display_name: str


class PhotoAdminSessionOut(BaseModel):
    id: int
    device_label: str
    ip: str
    created_at: datetime
    last_seen_at: datetime
    expires_at: datetime
    is_current: bool = False
