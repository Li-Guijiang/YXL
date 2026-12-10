import os
import re
import subprocess
import urllib.parse
from pathlib import Path

env_path = Path("/www/wwwroot/yxl/Kirameku-backend/.env")
text = env_path.read_text(encoding="utf-8")
match = re.search(r"^DATABASE_URL=(.*)$", text, re.M)
if not match:
    raise SystemExit("DATABASE_URL not found")
url = urllib.parse.urlparse(match.group(1).strip().strip('"').strip("'"))
db = url.path.lstrip("/")
if not db:
    raise SystemExit("database name not found")

env = os.environ.copy()
env["MYSQL_PWD"] = urllib.parse.unquote(url.password or "")
base = ["mysql", "-h", url.hostname or "127.0.0.1", "-u", url.username or "root", db]

check = (
    "SELECT COUNT(*) FROM information_schema.COLUMNS "
    f"WHERE TABLE_SCHEMA='{db}' AND TABLE_NAME='message' AND COLUMN_NAME='images'"
)
res = subprocess.run(base + ["-N", "-e", check], env=env, stdout=subprocess.PIPE, stderr=subprocess.PIPE, universal_newlines=True)
if res.returncode != 0:
    raise SystemExit("check failed: " + res.stderr.strip())
count = int(res.stdout.strip() or "0")
print("images column before:", count)
if count == 0:
    alter = "ALTER TABLE `message` ADD COLUMN `images` VARCHAR(2000) NOT NULL DEFAULT '' AFTER `owner_token`"
    res = subprocess.run(base + ["-e", alter], env=env, stdout=subprocess.PIPE, stderr=subprocess.PIPE, universal_newlines=True)
    if res.returncode != 0:
        raise SystemExit("alter failed: " + res.stderr.strip())
    print("alter done")
res = subprocess.run(base + ["-N", "-e", check], env=env, stdout=subprocess.PIPE, stderr=subprocess.PIPE, universal_newlines=True)
print("images column after:", res.stdout.strip())
