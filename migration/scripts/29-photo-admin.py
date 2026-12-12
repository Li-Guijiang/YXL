#!/usr/bin/env python3
"""初始化照片墙管理员配置与会话表。

用法（在 Kirameku-backend 目录，使用项目虚拟环境）：
    PHOTO_ADMIN_PASSWORD='...' python3 29-photo-admin.py

脚本只写入 bcrypt 哈希，不保存明文口令。若 .env 已有哈希则保持不变；
需要重置口令时先删除 PHOTO_ADMIN_PASSWORD_HASH 行再执行。
"""

import os
import sys
from pathlib import Path

import bcrypt
from dotenv import load_dotenv

BASE_DIR = Path("/www/wwwroot/yxl/Kirameku-backend")
ENV_PATH = BASE_DIR / ".env"
USERNAME = os.getenv("PHOTO_ADMIN_USERNAME", "杨小丽")

secret_file = Path("/tmp/photo_admin_secret")
password = os.getenv("PHOTO_ADMIN_PASSWORD", "")
if not password and secret_file.exists():
    password = secret_file.read_text(encoding="utf-8").strip()

text = ENV_PATH.read_text(encoding="utf-8") if ENV_PATH.exists() else ""
has_hash = "PHOTO_ADMIN_PASSWORD_HASH=" in text

if not has_hash:
    if not password:
        raise SystemExit("缺少 PHOTO_ADMIN_PASSWORD 或 /tmp/photo_admin_secret")
    password_hash = bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")
    with ENV_PATH.open("a", encoding="utf-8") as fh:
        if "PHOTO_ADMIN_USERNAME=" not in text:
            fh.write(f"\nPHOTO_ADMIN_USERNAME={USERNAME}\n")
        fh.write(f"PHOTO_ADMIN_PASSWORD_HASH={password_hash}\n")
        fh.write("PHOTO_ADMIN_SESSION_DAYS=30\n")
        fh.write("PHOTO_ADMIN_SESSION_HOURS=12\n")
    print("已写入管理员账号与密码哈希")
else:
    print("已存在密码哈希，保持不变")

# 重新加载 .env 后创建会话表
load_dotenv(ENV_PATH, override=True)
sys.path.insert(0, str(BASE_DIR))
from sqlmodel import SQLModel  # noqa: E402
from app.database import engine  # noqa: E402
import app.models  # noqa: F401,E402

SQLModel.metadata.create_all(engine)
print("会话表已就绪：photo_admin_session")
if secret_file.exists():
    secret_file.unlink()
    print("临时口令文件已删除")
