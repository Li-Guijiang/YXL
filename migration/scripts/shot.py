#!/usr/bin/env python3
"""最小无头浏览器截图脚本（仅标准库，走 DevTools 协议）。"""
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

BROWSERS = [
    r"C:\Program Files\Google\Chrome\Application\chrome.exe",
    r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
]


class WS:
    def __init__(self, url):
        assert url.startswith("ws://")
        rest = url[5:]
        hostport, path = rest.split("/", 1)
        host, port = hostport.split(":")
        self.sock = socket.create_connection((host, int(port)), timeout=30)
        key = base64.b64encode(os.urandom(16)).decode()
        req = (
            f"GET /{path} HTTP/1.1\r\nHost: {hostport}\r\nUpgrade: websocket\r\n"
            f"Connection: Upgrade\r\nSec-WebSocket-Key: {key}\r\nSec-WebSocket-Version: 13\r\n\r\n"
        )
        self.sock.sendall(req.encode())
        buf = b""
        while b"\r\n\r\n" not in buf:
            buf += self.sock.recv(4096)
        self.buf = b""

    def _recv(self, n):
        while len(self.buf) < n:
            self.buf += self.sock.recv(65536)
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


def main():
    url = sys.argv[1]
    out = sys.argv[2]
    width = int(sys.argv[3]) if len(sys.argv) > 3 else 430
    height = int(sys.argv[4]) if len(sys.argv) > 4 else 932
    full = "--full" in sys.argv
    scroll = 0
    for a in sys.argv[5:]:
        if a.startswith("--scroll="):
            scroll = int(a.split("=")[1])
    wait = 4.0
    for a in sys.argv[5:]:
        if a.startswith("--wait="):
            wait = float(a.split("=")[1])

    port = 9333
    profile = os.path.join(tempfile.gettempdir(), "shotprof_%d" % int(time.time()))
    proc = None
    for exe in BROWSERS:
        if not os.path.exists(exe):
            continue
        proc = subprocess.Popen(
            [exe, "--headless=new", "--disable-gpu", "--hide-scrollbars", "--no-first-run",
             "--no-default-browser-check", "--remote-allow-origins=*",
             "--remote-debugging-port=%d" % port, "--user-data-dir=" + profile,
             "--window-size=%d,%d" % (width, height), "about:blank"],
            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        # 等待调试端口
        ok = False
        for _ in range(40):
            try:
                with urllib.request.urlopen("http://127.0.0.1:%d/json/version" % port, timeout=1):
                    ok = True
                    break
            except Exception:
                time.sleep(0.25)
        if ok:
            break
        proc.terminate()
        port += 1
    if not proc:
        print("no browser")
        return 1

    target = None
    for _ in range(40):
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
    if not target:
        print("no target")
        return 1

    ws = WS(target["webSocketDebuggerUrl"])
    i = [0]

    def cmd(method, params=None, timeout=30):
        i[0] += 1
        mid = i[0]
        ws.send({"id": mid, "method": method, "params": params or {}})
        end = time.time() + timeout
        while time.time() < end:
            msg = ws.recv()
            if msg.get("id") == mid:
                return msg.get("result", {})
        raise TimeoutError(method)

    cmd("Page.enable")
    cmd("Emulation.setDeviceMetricsOverride", {"width": width, "height": height,
                                              "deviceScaleFactor": 2, "mobile": width < 700})
    cmd("Page.navigate", {"url": url})
    time.sleep(wait)
    # 滚动到底再回顶，触发懒加载
    if full:
        cmd("Runtime.evaluate", {"expression": "window.scrollTo(0, document.body.scrollHeight)"})
        time.sleep(2.0)
        cmd("Runtime.evaluate", {"expression": "window.scrollTo(0, 0)"})
        time.sleep(1.0)
    if scroll:
        cmd("Runtime.evaluate", {"expression": "window.scrollTo(0,%d)" % scroll})
        time.sleep(1.2)
    for a in sys.argv[5:]:
        if a.startswith("--eval="):
            r = cmd("Runtime.evaluate", {"expression": a[len("--eval="):], "returnByValue": True})
            v = r.get("result", {}).get("value")
            if v is not None:
                print("eval →", v)
            time.sleep(1.2)
    res = cmd("Page.captureScreenshot", {"format": "png", "captureBeyondViewport": bool(full)})
    with open(out, "wb") as f:
        f.write(base64.b64decode(res["data"]))
    print("saved", out, os.path.getsize(out))
    try:
        cmd("Browser.close", timeout=5)
    except Exception:
        pass
    proc.terminate()
    return 0


if __name__ == "__main__":
    sys.exit(main())
