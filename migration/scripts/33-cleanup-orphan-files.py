#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Find and delete orphan album photo files (not referenced by any album photo) on the server."""
import json
import os
import posixpath
import re
import requests

import paramiko

BASE = "https://liguijiang.com"
UPLOADS = "/www/wwwroot/yxl/Kirameku-backend/uploads"

s = requests.Session()
albums = s.get(BASE + "/yxl/api/albums", timeout=20).json()
referenced = set()
for a in albums:
    for p in s.get(BASE + "/yxl/api/albums/%d/photos" % a["id"], timeout=20).json():
        url = p["url"]
        if url.startswith("/yxl/uploads/"):
            name = url.rsplit("/", 1)[1]
            stem = name[:-5] if name.endswith(".webp") else name
            referenced.update({name, stem + "_t.webp", stem + "_m.webp"})

client = paramiko.SSHClient()
client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
client.connect(os.environ["SSH_HOST"], username="root", password=os.environ["SSH_PASS"],
               timeout=20, allow_agent=False, look_for_keys=False)
_, out, _ = client.exec_command("ls -1 %s" % UPLOADS, timeout=30)
files = [f.strip() for f in out.read().decode().splitlines() if f.strip()]

orphans = [f for f in files if re.fullmatch(r"photo_[0-9a-f]+(_[tm])?\.webp", f) and f not in referenced]
print("albums:", [(a["title"], a["photo_count"]) for a in albums])
print("photo files:", len([f for f in files if f.startswith("photo_")]), "referenced:", len(referenced), "orphans:", orphans)

if orphans:
    cmd = "rm -f " + " ".join(posixpath.join(UPLOADS, f) for f in orphans) + " && echo DELETED"
    _, out, err = client.exec_command(cmd, timeout=30)
    print(out.read().decode().strip(), err.read().decode().strip())

_, out, _ = client.exec_command("ls -1 %s | grep '^photo_' | wc -l" % UPLOADS, timeout=30)
print("remaining photo files:", out.read().decode().strip())
client.close()

