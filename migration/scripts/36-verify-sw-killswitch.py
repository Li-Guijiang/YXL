#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""模拟用户浏览器里的旧 Service Worker 缓存，再验证 kill-switch 能自动清理并刷新。

流程：
1) 服务器临时恢复旧 sw.js；
2) 无头浏览器打开主站并注册旧 SW，访问 /yxl/api/albums 把响应写进 SW 缓存；
3) 服务器换回 kill-switch sw.js；
4) 浏览器重新导航 /yxl/photowall，等待 SW 自动升级 → 清缓存 → 注销 → 页面带 _cache_reset 重新加载；
5) 断言：registrations 为空、Cache Storage 为空、页面显示当前相册数据。
"""
import base64
import json
import os
import socket
import struct
import subprocess
import tempfile
import time
import urllib.request

import paramiko

BASE = "https://liguijiang.com"
WEB = "/www/wwwroot/liguijiang.com/web"
CHROME = r"C:\Program Files\Google\Chrome\Application\chrome.exe"
OLD_SW = "/root/old-sw.js"
KILL_SW = "/root/sw-killswitch.js"

ssh = paramiko.SSHClient()
ssh.set_missing_host_key_policy(paramiko.AutoAddPolicy())
ssh.connect(os.environ["SSH_HOST"], username="root", password=os.environ["SSH_PASS"],
            timeout=20, allow_agent=False, look_for_keys=False)


def sh(cmd):
    _, out, err = ssh.exec_command(cmd, timeout=60)
    return out.read().decode("utf-8", "replace").strip() + err.read().decode("utf-8", "replace").strip()


class WS:
    def __init__(self, url):
        rest = url[5:]
        hostport, path = rest.split("/", 1)
        host, port = hostport.split(":")
        self.sock = socket.create_connection((host, int(port)), timeout=30)
        key = base64.b64encode(os.urandom(16)).decode()
        self.sock.sendall((f"GET /{path} HTTP/1.1\r\nHost: {hostport}\r\nUpgrade: websocket\r\n"
                           f"Connection: Upgrade\r\nSec-WebSocket-Key: {key}\r\nSec-WebSocket-Version: 13\r\n\r\n").encode())
        buf = b""
        while b"\r\n\r\n" not in buf:
            buf += self.sock.recv(4096)
        self.buf = b""

    def _recv(self, n):
        while len(self.buf) < n:
            chunk = self.sock.recv(65536)
            if not chunk:
                raise ConnectionError("closed")
            self.buf += chunk
        out, self.buf = self.buf[:n], self.buf[n:]
        return out

    def send(self, obj):
        data = json.dumps(obj).encode()
        header = bytearray([0x81])
        ln = len(data)
        if ln < 126:
            header.append(0x80 | ln)
        elif ln < 65536:
            header.append(0x80 | 126)
            header += struct.pack("!H", ln)
        else:
            header.append(0x80 | 127)
            header += struct.pack("!Q", ln)
        mask = os.urandom(4)
        header += mask
        self.sock.sendall(bytes(header) + bytes(b ^ mask[i % 4] for i, b in enumerate(data)))

    def recv(self):
        while True:
            b1, b2 = self._recv(2)
            opcode = b1 & 0x0F
            ln = b2 & 0x7F
            if ln == 126:
                ln = struct.unpack("!H", self._recv(2))[0]
            elif ln == 127:
                ln = struct.unpack("!Q", self._recv(8))[0]
            payload = self._recv(ln)
            if opcode == 0x9:
                self.sock.sendall(b"\x8a\x80" + os.urandom(4))
                continue
            if opcode in (0x1, 0x2):
                return json.loads(payload.decode("utf-8", "replace"))


port = 9521
profile = os.path.join(tempfile.gettempdir(), "swtest_%d" % int(time.time()))
proc = subprocess.Popen([CHROME, "--headless=new", "--disable-gpu", "--no-first-run",
                         "--no-default-browser-check", "--remote-allow-origins=*",
                         "--remote-debugging-port=%d" % port, "--user-data-dir=" + profile,
                         "--window-size=1440,900", "about:blank"],
                        stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
target = None
for _ in range(100):
    try:
        with urllib.request.urlopen("http://127.0.0.1:%d/json/list" % port, timeout=2) as r:
            for t in json.load(r):
                if t.get("type") == "page":
                    target = t
                    break
    except Exception:
        pass
    if target:
        break
    time.sleep(0.25)
ws = WS(target["webSocketDebuggerUrl"])
i = [0]
pending = {}


def pump(t=0.2):
    end = time.time() + t
    ws.sock.settimeout(0.2)
    while time.time() < end:
        try:
            m = ws.recv()
        except socket.timeout:
            continue
        except Exception:
            return
        if "id" in m:
            pending[m["id"]] = m


def cmd(method, params=None, timeout=90):
    i[0] += 1
    mid = i[0]
    ws.send({"id": mid, "method": method, "params": params or {}})
    end = time.time() + timeout
    while time.time() < end:
        pump(0.1)
        if mid in pending:
            return pending.pop(mid).get("result", {})
    raise TimeoutError(method)


def ev(expr, await_promise=True):
    r = cmd("Runtime.evaluate", {"expression": expr, "returnByValue": True, "awaitPromise": await_promise})
    return (r.get("result", {}) or {}).get("value")


def wait(expr, timeout=30):
    end = time.time() + timeout
    while time.time() < end:
        try:
            if ev(expr):
                return True
        except Exception:
            pass
        time.sleep(0.4)
    return False


def check(name, ok, detail=""):
    print(("PASS " if ok else "FAIL ") + name + (("  " + str(detail)) if detail != "" else ""), flush=True)
    return ok


results = []
try:
    cmd("Page.enable")
    cmd("Runtime.enable")

    # ---------- 1. 恢复旧 SW ----------
    print("\n[1] 临时安装旧 Service Worker", flush=True)
    sh(f"cp -a {OLD_SW} {WEB}/sw.js && chmod 644 {WEB}/sw.js && wc -c {WEB}/sw.js")
    time.sleep(1)

    cmd("Page.navigate", {"url": BASE + "/"})
    time.sleep(3)
    reg = ev("""(navigator.serviceWorker.register('/sw.js')
        .then(r => 'registered:' + (r.active ? 'active' : 'installing'))
        .catch(e => 'error:' + e.message))""")
    print("  register:", reg)
    # 等 SW 激活并接管
    ok1 = wait("!!(navigator.serviceWorker.controller)", 25)
    results.append(check("旧 SW 已注册并接管页面", ok1))
    # 刷新一次确保由 SW 控制，并让 SW 缓存 /yxl/api/albums
    cmd("Page.navigate", {"url": BASE + "/"})
    time.sleep(2)
    stale = ev("""fetch('/yxl/api/albums', {cache:'no-store'}).then(r=>r.json())
        .then(d=>{ const counts=d.map(a=>a.photo_count); return JSON.stringify({albums:d.length, counts}); })
        .catch(e=>'err:'+e.message)""")
    print("  当前相册（会被旧 SW 缓存）:", stale)
    time.sleep(1.5)
    cached = ev("""caches.keys().then(async keys => {
        const u = location.origin + '/yxl/api/albums';
        const hit = await caches.match(u);
        return JSON.stringify({keys, cached: !!hit});
    })""")
    print("  SW 缓存状态:", cached)
    cinfo = json.loads(cached or "{}")
    results.append(check("旧 SW 已缓存 /yxl/api 数据（复现问题）", cinfo.get("cached") is True and len(cinfo.get("keys") or []) > 0, cinfo))

    # ---------- 2. 换回 kill-switch ----------
    print("\n[2] 服务器更新为 kill-switch sw.js", flush=True)
    sh(f"cp -a {KILL_SW} {WEB}/sw.js && chmod 644 {WEB}/sw.js && wc -c {WEB}/sw.js")
    print("  已更新:", sh(f"head -2 {WEB}/sw.js"))
    time.sleep(1)

    # ---------- 3. 正常刷新页面，等待 SW 自动升级 ----------
    print("\n[3] 用户刷新页面 → 等待自动升级/清缓存/注销/自动跳转", flush=True)
    cmd("Page.navigate", {"url": BASE + "/yxl/photowall"})
    # 浏览器在这里做 soft update：安装新 SW → activate → 清缓存 → unregister → 带 _cache_reset 重新导航
    ok3 = wait("location.search.includes('_cache_reset')", 40)
    results.append(check("页面被 kill-switch 自动带版本参数重新导航", ok3, ev("location.href")))
    time.sleep(2)
    regs = ev("navigator.serviceWorker.getRegistrations().then(rs => JSON.stringify({count: rs.length}))")
    print("  registrations:", regs)
    results.append(check("旧 SW 已注销（registrations=0）", json.loads(regs or "{}").get("count") == 0, regs))
    caches_after = ev("caches.keys().then(async keys => JSON.stringify({keys, count: keys.length}))")
    print("  caches:", caches_after)
    results.append(check("历史 Cache Storage 已清空", json.loads(caches_after or "{}").get("count") == 0, caches_after))

    # ---------- 4. 数据恢复为最新 ----------
    print("\n[4] 校验数据已是最新", flush=True)
    live = ev("""fetch('/yxl/api/albums', {cache:'no-store'}).then(r=>r.json())
        .then(d=>JSON.stringify({albums:d.length, titles:d.map(a=>a.title), counts:d.map(a=>a.photo_count)}))
        .catch(e=>'err:'+e.message)""")
    print("  最新相册:", live)
    data = json.loads(live or "{}")
    results.append(check("接口已返回最新相册（含 111/1111 等 4 个）", data.get("albums") == 4, data))
    titles = ev("JSON.stringify([...document.querySelectorAll('[data-testid=album-card]')].map(e=>e.getAttribute('data-album-title')))")
    print("  页面相册卡:", titles)
    results.append(check("页面已渲染最新相册列表", "她的日常" in (titles or ""), titles))

finally:
    # 确保服务器保持 kill-switch
    sh(f"cp -a {KILL_SW} {WEB}/sw.js && chmod 644 {WEB}/sw.js")
    try:
        cmd("Browser.close", timeout=5)
    except Exception:
        pass
    try:
        proc.terminate()
    except Exception:
        pass
    ssh.close()

print("\n===== RESULT =====")
passed = sum(1 for _, ok in results if ok)
print("%d/%d PASS" % (passed, len(results)))
