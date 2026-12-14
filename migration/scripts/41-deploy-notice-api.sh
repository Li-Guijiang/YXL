#!/usr/bin/env bash
set -uo pipefail
BE=/www/wwwroot/yxl/Kirameku-backend
SRC=/root/notice-upload

echo "=== 1. copy new backend files ==="
cp -a "$SRC/notice_message.py" "$BE/app/models/notice_message.py"
cp -a "$SRC/notice.py" "$BE/app/schemas/notice.py"
cp -a "$SRC/notice_service.py" "$BE/app/services/notice_service.py"
cp -a "$SRC/notice_messages.py" "$BE/app/api/notice_messages.py"
chown www:www "$BE/app/models/notice_message.py" "$BE/app/schemas/notice.py" "$BE/app/services/notice_service.py" "$BE/app/api/notice_messages.py" 2>/dev/null || true
ls -l "$BE/app/models/notice_message.py" "$BE/app/schemas/notice.py" "$BE/app/services/notice_service.py" "$BE/app/api/notice_messages.py"

echo "=== 2. patch imports / routers ==="
cd "$BE"
python3 - <<'PY'
import io, sys

def patch(path, anchor, insert, must=True):
    s = io.open(path, encoding="utf-8").read()
    if insert.strip() in s:
        print(path, "already patched")
        return
    if anchor not in s:
        print("WARN anchor not found:", path); return
    s = s.replace(anchor, anchor + "\n" + insert, 1)
    io.open(path, "w", encoding="utf-8", newline="\n").write(s)
    print(path, "patched")

patch("/www/wwwroot/yxl/Kirameku-backend/app/models/__init__.py",
      "from app.models.photo_admin_session import PhotoAdminSession",
      "from app.models.notice_message import NoticeMessage")
patch("/www/wwwroot/yxl/Kirameku-backend/app/models/__init__.py",
      '    "PhotoAdminSession",',
      '    "NoticeMessage",')
patch("/www/wwwroot/yxl/Kirameku-backend/app/schemas/__init__.py",
      "from app.schemas.photo_admin import PhotoAdminLogin, PhotoAdminInfo, PhotoAdminSessionOut",
      "from app.schemas.notice import NoticeMessageCreate, NoticeMessageOut")
patch("/www/wwwroot/yxl/Kirameku-backend/app/schemas/__init__.py",
      '    "PhotoAdminLogin", "PhotoAdminInfo", "PhotoAdminSessionOut",',
      '    "NoticeMessageCreate", "NoticeMessageOut",')
patch("/www/wwwroot/yxl/Kirameku-backend/app/api/router.py",
      "from app.api.photo_admin import router as photo_admin_router",
      "from app.api.notice_messages import router as notice_messages_router")
patch("/www/wwwroot/yxl/Kirameku-backend/app/api/router.py",
      "api_router.include_router(photo_admin_router)",
      "api_router.include_router(notice_messages_router)")
PY

echo "=== 3. restart backend ==="
pm2 restart yxl-backend --update-env
sleep 4
pm2 list --no-color | grep -E "yxl-backend" || true

echo "=== 4. health & table check ==="
curl -s --max-time 10 http://127.0.0.1:8000/api/health; echo
curl -s --max-time 10 http://127.0.0.1:8000/api/notice-messages; echo
echo "=== 5. post test message ==="
curl -s --max-time 10 -X POST -H 'Content-Type: application/json' \
  -d '{"nickname":"部署自检","content":"这是部署自检留言，稍后删除"}' \
  http://127.0.0.1:8000/api/notice-messages; echo
curl -s --max-time 10 http://127.0.0.1:8000/api/notice-messages; echo
echo "=== 6. cleanup test row ==="
cd "$BE" && python3 - <<'PY'
from sqlmodel import Session, select
from app.database import engine
from app.models import NoticeMessage
with Session(engine) as s:
    rows = s.exec(select(NoticeMessage).where(NoticeMessage.content.contains("部署自检"))).all()
    for r in rows:
        s.delete(r)
        print("deleted", r.id)
    s.commit()
PY
echo "=== 7. final public check ==="
curl -s --max-time 10 "https://liguijiang.com/yxl/api/notice-messages" -k | head -c 500; echo
