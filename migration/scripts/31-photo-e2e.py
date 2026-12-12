#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""照片墙端到端验收 v2：访客浏览 → 登录 → 新建相册 → 上传 → 刷新持久化 → 匿名可见。

测试数据自动清理（数据库），上传文件清单写到 tools/e2e/last-cleanup.json 由外部删除。
"""
import base64
import json
import os
import socket
import struct
import subprocess
import sys
import tempfile
import time
import urllib.request

import requests
from PIL import Image

BASE = "https://liguijiang.com"
PAGE = BASE + "/yxl/photowall"
OUT = r"D:\WorkBuddy\2026-12-08-23-15-49\tools\e2e"
TEST_IMG = r"D:\WorkBuddy\2026-12-08-23-15-49\tools\e2e-test-photo.jpg"
ALBUM_TITLE = "E2E测试相册"
CAPTION = "E2E测试照片"
PASSWORD = "yxl456800"

os.makedirs(OUT, exist_ok=True)
if not os.path.exists(TEST_IMG):
    img = Image.new("RGB", (960, 720))
    px = img.load()
    for y in range(720):
        for x in range(960):
            px[x, y] = (60 + x * 180 // 960, 100 + y * 120 // 720, 200 - x * 100 // 960)
    img.save(TEST_IMG, "JPEG", quality=88)

BROWSERS = [
    r"C:\Program Files\Google\Chrome\Application\chrome.exe",
    r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
]


class WS:
    def __init__(self, url):
        rest = url[5:]
        hostport, path = rest.split("/", 1)
        host, port = hostport.split(":")
        self.sock = socket.create_connection((host, int(port)), timeout=30)
        key = base64.b64encode(os.urandom(16)).decode()
        self.sock.sendall((f"GET /{path} HTTP/1.1\r\nHost: {hostport}\r\nUpgrade: websocket\r\n"
                           f"Connection: Upgrade\r\nSec-WebSocket-Key: {key}\r\n"
                           f"Sec-WebSocket-Version: 13\r\n\r\n").encode())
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


class CDP:
    def __init__(self, width=1440, height=900):
        port = 9501
        profile = os.path.join(tempfile.gettempdir(), "e2eprof_%d" % int(time.time()))
        for exe in BROWSERS:
            if not os.path.exists(exe):
                continue
            self.proc = subprocess.Popen(
                [exe, "--headless=new", "--disable-gpu", "--hide-scrollbars", "--no-first-run",
                 "--no-default-browser-check", "--remote-allow-origins=*",
                 "--remote-debugging-port=%d" % port, "--user-data-dir=" + profile,
                 "--window-size=%d,%d" % (width, height), "about:blank"],
                stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            ok = False
            for _ in range(60):
                try:
                    urllib.request.urlopen("http://127.0.0.1:%d/json/version" % port, timeout=1)
                    ok = True
                    break
                except Exception:
                    time.sleep(0.25)
            if ok:
                break
            self.proc.terminate()
            port += 1
        target = None
        for _ in range(60):
            try:
                with urllib.request.urlopen("http://127.0.0.1:%d/json/list" % port, timeout=2) as r:
                    for t in json.load(r):
                        if t.get("type") == "page" and t.get("webSocketDebuggerUrl"):
                            target = t
                            break
            except Exception:
                pass
            if target:
                break
            time.sleep(0.25)
        self.ws = WS(target["webSocketDebuggerUrl"])
        self.i = 0
        self.pending = {}
        self.cmd("Page.enable")
        self.cmd("Runtime.enable")
        self.cmd("DOM.enable")
        self.cmd("Network.enable")
        self.cmd("Emulation.setDeviceMetricsOverride", {"width": width, "height": height,
                                                        "deviceScaleFactor": 1, "mobile": width < 700})

    def pump(self, timeout=0.2):
        end = time.time() + timeout
        self.ws.sock.settimeout(0.2)
        while time.time() < end:
            try:
                msg = self.ws.recv()
            except socket.timeout:
                continue
            except Exception:
                return
            if "id" in msg:
                self.pending[msg["id"]] = msg

    def cmd(self, method, params=None, timeout=90):
        self.i += 1
        mid = self.i
        self.ws.send({"id": mid, "method": method, "params": params or {}})
        end = time.time() + timeout
        while time.time() < end:
            self.pump(0.1)
            if mid in self.pending:
                return self.pending.pop(mid).get("result", {})
        raise TimeoutError(method)

    def ev(self, expr):
        r = self.cmd("Runtime.evaluate", {"expression": expr, "returnByValue": True, "awaitPromise": True})
        return (r.get("result", {}) or {}).get("value")

    def shot(self, name, full=False):
        r = self.cmd("Page.captureScreenshot", {"format": "png", "captureBeyondViewport": full}, timeout=120)
        p = os.path.join(OUT, name + ".png")
        open(p, "wb").write(base64.b64decode(r["data"]))
        print("  shot:", name, flush=True)

    def wait(self, expr, timeout=30, interval=0.25):
        end = time.time() + timeout
        while time.time() < end:
            try:
                if self.ev(expr):
                    return True
            except Exception:
                pass
            time.sleep(interval)
        return False

    def wait_sel(self, selector, timeout=30):
        return self.wait("!!document.querySelector(%s)" % json.dumps(selector), timeout)

    def click(self, selector):
        res = self.ev("(()=>{const el=document.querySelector(%s); if(!el) return false; el.click(); return true;})()" % json.dumps(selector))
        time.sleep(0.4)
        return bool(res)

    def set_input(self, selector, value):
        expr = """(() => {
          const el = document.querySelector(%s);
          if (!el) return false;
          const proto = el.tagName === 'TEXTAREA' ? window.HTMLTextAreaElement.prototype : window.HTMLInputElement.prototype;
          const setter = Object.getOwnPropertyDescriptor(proto, 'value').set;
          setter.call(el, %s);
          el.dispatchEvent(new Event('input', { bubbles: true }));
          el.dispatchEvent(new Event('change', { bubbles: true }));
          return true;
        })()""" % (json.dumps(selector), json.dumps(value))
        ok = bool(self.ev(expr))
        time.sleep(0.2)
        return ok

    def set_file(self, selector, path):
        doc = self.cmd("DOM.getDocument", {"depth": 1})
        node = self.cmd("DOM.querySelector", {"nodeId": doc["root"]["nodeId"], "selector": selector})
        node_id = node.get("nodeId")
        if not node_id:
            return False
        self.cmd("DOM.setFileInputFiles", {"files": [path], "nodeId": node_id})
        time.sleep(0.4)
        return True

    def key(self, key, code, vk):
        self.cmd("Input.dispatchKeyEvent", {"type": "keyDown", "key": key, "code": code,
                                            "windowsVirtualKeyCode": vk, "nativeVirtualKeyCode": vk})
        self.cmd("Input.dispatchKeyEvent", {"type": "keyUp", "key": key, "code": code,
                                            "windowsVirtualKeyCode": vk, "nativeVirtualKeyCode": vk})

    def reload(self):
        self.cmd("Page.reload", {"ignoreCache": True})
        time.sleep(2)
        self.wait("document.body.innerText.includes('照片墙')", 30)
        self.wait_sel('[data-testid="album-card"]', 30) or self.wait("document.body.innerText.includes('暂无相册')", 10)


def album_titles(c):
    return json.loads(c.ev("JSON.stringify([...document.querySelectorAll('[data-testid=album-card]')].map(e=>e.getAttribute('data-album-title')))") or "[]")


def main():
    results = []

    def check(name, ok, detail=""):
        results.append((name, bool(ok), detail))
        print(("PASS " if ok else "FAIL ") + name + (("  " + str(detail)) if detail != "" else ""), flush=True)

    c = CDP()
    album_id = None
    photo_urls = []
    try:
        # ---------- 1. 访客 ----------
        print("\n[1] 访客浏览", flush=True)
        c.cmd("Page.navigate", {"url": PAGE})
        c.wait_sel('[data-testid="album-card"]', 45)
        time.sleep(0.8)
        titles = album_titles(c)
        check("访客看到相册列表", len(titles) >= 2, titles)
        check("访客无管理员标识", not c.ev("document.body.innerText.includes('管理员 ·')"))
        c.shot("01_visitor_grid")

        covers = c.ev("""JSON.stringify([...document.images].filter(i=>/_t\\.(webp|jpg)/.test(i.src)).map(i=>({n:i.src.split('/').pop(),w:i.naturalWidth,s:i.complete})))""")
        print("   covers:", covers, flush=True)
        cover_ok = c.ev("""[...document.images].filter(i=>/_t\\.(webp|jpg)/.test(i.src)).every(i=>i.complete && i.naturalWidth>0)""")
        check("封面缩略图全部加载", bool(cover_ok))

        # ---------- 2. 打开相册 ----------
        print("\n[2] 打开相册查看照片", flush=True)
        t0 = time.time()
        check("点击相册打开查看器", c.click('[data-testid="album-card"][data-album-title="她的日常"]'))
        c.wait_sel('[data-testid="album-back"]', 20)
        c.wait("document.querySelectorAll('[data-testid=photo-card]').length > 0", 30)
        c.wait("""(()=>{const imgs=[...document.querySelectorAll('[data-testid=photo-card] img')];
          return imgs.length>0 && imgs.every(i=>i.complete && i.naturalWidth>0);})()""", 40)
        load_ms = int((time.time() - t0) * 1000)
        stats = c.ev("""JSON.stringify((()=>{
          const imgs=[...document.querySelectorAll('[data-testid=photo-card] img')];
          return {count:imgs.length, loaded:imgs.filter(i=>i.complete && i.naturalWidth>0).length,
                  thumbs:imgs.filter(i=>/_t\\.(webp|jpg)/.test(i.src)).length,
                  header:[...document.querySelectorAll('h2')].map(h=>h.textContent).join('|')};
        })())""")
        print("   album stats:", stats, f"({load_ms}ms)", flush=True)
        ps = json.loads(stats or "{}")
        check("相册照片渲染并加载", ps.get("count", 0) >= 10 and ps.get("loaded") == ps.get("count"), ps)
        check("网格全部使用缩略图", ps.get("thumbs", 0) == ps.get("count"), ps)
        check("没有误显示「还没有照片」", not c.ev("document.body.innerText.includes('这个相册还没有照片')"))
        c.shot("02_album_viewer")

        # 灯箱
        c.click('[data-testid="photo-card"]')
        c.wait("/(^|\\D)\\d+ \\/ \\d+(\\D|$)/.test(document.body.innerText)", 15)
        time.sleep(1.2)
        lightbox_ok = c.ev("""(()=>{const imgs=[...document.images].filter(i=>/\\/yxl\\/(uploads|images)\\//.test(i.src) && i.naturalWidth>0);
          return imgs.length>0;})()""")
        check("灯箱打开并显示原图", bool(lightbox_ok))
        c.shot("03_lightbox")
        c.key("Escape", "Escape", 27)
        time.sleep(0.6)

        # 关闭查看器（ESC 只应关闭灯箱，不应连带关闭相册）
        check("ESC 后相册查看器仍然打开", c.ev("!!document.querySelector('[data-testid=album-back]')"))
        check("返回相册网格", c.click('[data-testid="album-back"]'))
        c.wait("!document.querySelector('[data-testid=album-back]')", 10)
        time.sleep(0.6)
        check("其他相册未被挤掉", len(album_titles(c)) >= 2, album_titles(c))
        c.shot("04_back_to_grid")

        # ---------- 3. 登录 ----------
        print("\n[3] 管理员登录", flush=True)
        check("点添加照片弹登录框", c.click('[data-testid="add-photo"]'))
        check("登录框出现", c.wait_sel('[data-testid="login-password"]', 15))
        c.shot("05_login")
        check("输入密码", c.set_input('[data-testid="login-password"]', PASSWORD))
        check("提交登录", c.click('[data-testid="login-submit"]'))
        c.wait("document.body.innerText.includes('管理员 ·')", 20)
        check("登录成功", c.ev("document.body.innerText.includes('管理员 ·')"))
        check("登录后直接进入上传弹窗", c.wait_sel('[data-testid="upload-submit"]', 20))
        c.shot("06_upload_modal")

        # ---------- 4. 弹窗内新建相册 ----------
        print("\n[4] 新建相册", flush=True)
        check("展开新建相册输入", c.click('[data-testid="upload-create-toggle"]'))
        check("填入相册名", c.wait_sel('[data-testid="upload-new-title"]', 10) and c.set_input('[data-testid="upload-new-title"]', ALBUM_TITLE))
        check("确认创建", c.click('[data-testid="upload-create-confirm"]'))
        created = c.wait("""(()=>{const s=document.querySelector('[data-testid=upload-album-select]');
          return s && s.selectedOptions[0] && s.selectedOptions[0].textContent.includes(%s);})()""" % json.dumps(ALBUM_TITLE), 25)
        check("新相册创建并自动选中", created)
        check("相册下拉含新相册", c.ev("""(()=>{const s=document.querySelector('[data-testid=upload-album-select]');
          return s && [...s.options].some(o=>o.textContent.includes(%s));})()""" % json.dumps(ALBUM_TITLE)))
        c.shot("07_album_created")

        # ---------- 5. 上传 ----------
        print("\n[5] 上传照片", flush=True)
        check("选择图片文件", c.set_file('[data-testid="upload-file"]', TEST_IMG))
        check("出现待上传预览", c.wait("document.body.innerText.includes('已选择 1 张')", 15))
        check("填写照片说明", c.set_input('[data-testid="upload-caption"]', CAPTION))
        c.shot("08_before_upload")
        t0 = time.time()
        check("点击开始上传", c.click('[data-testid="upload-submit"]'))
        upload_ok = c.wait("document.body.innerText.includes(%s)" % json.dumps(CAPTION), 120)
        upload_ms = int((time.time() - t0) * 1000)
        check("上传后立即显示在相册中", upload_ok, f"{upload_ms}ms")
        c.wait("""(()=>{const cards=document.querySelectorAll('[data-testid=photo-card] img');
          return cards.length>0 && [...cards].some(i=>i.complete && i.naturalWidth>0);})()""", 30)
        time.sleep(0.8)
        c.shot("09_uploaded_instant")

        # ---------- 6. 刷新持久化 ----------
        print("\n[6] 刷新持久化", flush=True)
        c.reload()
        check("刷新后新相册在列表", ALBUM_TITLE in album_titles(c), album_titles(c))
        c.click('[data-testid="album-card"][data-album-title="%s"]' % ALBUM_TITLE)
        check("刷新后照片仍可见", c.wait("document.body.innerText.includes(%s)" % json.dumps(CAPTION), 30))
        c.wait("""(()=>{const imgs=[...document.querySelectorAll('[data-testid=photo-card] img')];
          return imgs.length>0 && imgs.every(i=>i.complete && i.naturalWidth>0);})()""", 30)
        c.shot("10_persist")
        c.click('[data-testid="album-back"]')

        # ---------- 7. 匿名访客 ----------
        print("\n[7] 匿名访客可见", flush=True)
        c.cmd("Network.clearBrowserCookies")
        c.reload()
        check("匿名访客看到新相册", ALBUM_TITLE in album_titles(c), album_titles(c))
        check("匿名访客无管理员入口", not c.ev("document.body.innerText.includes('管理员 ·')"))
        c.click('[data-testid="album-card"][data-album-title="%s"]' % ALBUM_TITLE)
        check("匿名访客看到照片", c.wait("document.body.innerText.includes(%s)" % json.dumps(CAPTION), 30)
              and c.ev("""(()=>{const imgs=[...document.querySelectorAll('[data-testid=photo-card] img')];
                return imgs.length>0 && imgs.every(i=>i.complete && i.naturalWidth>0);})()"""))
        c.shot("11_anonymous")
        c.click('[data-testid="album-back"]')

        # ---------- 8. 移动端 ----------
        print("\n[8] 移动端", flush=True)
        c.cmd("Emulation.setDeviceMetricsOverride", {"width": 430, "height": 932, "deviceScaleFactor": 2, "mobile": True})
        c.reload()
        overflow = c.ev("document.documentElement.scrollWidth - document.documentElement.clientWidth")
        check("移动端无横向溢出", (overflow or 0) <= 1, f"{overflow}px")
        c.shot("12_mobile_grid")
        c.click('[data-testid="album-card"][data-album-title="她的日常"]')
        c.wait("document.querySelectorAll('[data-testid=photo-card]').length > 0", 30)
        time.sleep(1.0)
        overflow2 = c.ev("document.documentElement.scrollWidth - document.documentElement.clientWidth")
        check("移动端相册查看器无横向溢出", (overflow2 or 0) <= 1, f"{overflow2}px")
        c.shot("13_mobile_viewer")

    finally:
        # 记录并清理测试数据
        print("\n[cleanup]", flush=True)
        try:
            s = requests.Session()
            s.post(BASE + "/yxl/api/photo-admin/login",
                   json={"username": "杨小丽", "password": PASSWORD, "remember": False}, timeout=20)
            for a in s.get(BASE + "/yxl/api/albums", timeout=20).json():
                if a["title"] == ALBUM_TITLE:
                    album_id = a["id"]
                    photos = s.get(BASE + "/yxl/api/albums/%d/photos" % album_id, timeout=20).json()
                    photo_urls = [p["url"] for p in photos]
                    code = s.delete(BASE + "/yxl/api/albums/%d" % album_id, timeout=20).status_code
                    print("  deleted album", album_id, "photos:", photo_urls, "->", code)
            json.dump({"album_id": album_id, "photo_urls": photo_urls},
                      open(os.path.join(OUT, "last-cleanup.json"), "w", encoding="utf-8"), ensure_ascii=False)
            print("  remaining:", [(a["title"], a["photo_count"]) for a in s.get(BASE + "/yxl/api/albums", timeout=20).json()])
        except Exception as e:
            print("  cleanup error:", e)

        try:
            c.cmd("Browser.close", timeout=5)
        except Exception:
            pass
        try:
            c.proc.terminate()
        except Exception:
            pass

    print("\n===== RESULT =====")
    passed = sum(1 for _, ok, _ in results if ok)
    for name, ok, detail in results:
        print(("PASS " if ok else "FAIL ") + name)
    print("TOTAL: %d/%d" % (passed, len(results)))
    sys.exit(0 if passed == len(results) else 1)


if __name__ == "__main__":
    main()
