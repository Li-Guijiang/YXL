#!/usr/bin/env bash
set -uo pipefail
cd /www/wwwroot/yxl/Kirameku-backend
/www/wwwroot/yxl/venv/bin/python - <<'PY'
from sqlmodel import Session, select
from app.database import engine
from app.models import NoticeMessage
bad = ("E2E自检", "部署自检", "部署验证", "公告测试")
with Session(engine) as s:
    for r in s.exec(select(NoticeMessage)).all():
        if any(k in (r.content or "") for k in bad):
            s.delete(r)
            print("deleted", r.id, r.content)
    s.commit()
    print("remaining:", [(r.id, r.nickname, r.content) for r in s.exec(select(NoticeMessage)).all()])
PY
echo "--- public ---"
curl -s -k --max-time 10 https://liguijiang.com/yxl/api/notice-messages; echo
