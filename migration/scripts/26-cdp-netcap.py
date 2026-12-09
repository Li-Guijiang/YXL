#!/usr/bin/env python3
"""Headless Chrome + CDP: open a page, capture all network requests, DOM text, links, screenshot.

Usage:
  python tools/netcap.py <url> <outprefix> [--w=1440] [--h=900] [--wait=20] [--full]
Writes <outprefix>.json (requests/dom/links) and <outprefix>.png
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
            chunk = self.sock.recv(65536)
            if not chunk:
                raise ConnectionError("websocket closed")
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


def main():
    url = sys.argv[1]
    prefix = sys.argv[2]
    width, height = 1440, 900
    wait = 20.0
    full = "--full" in sys.argv
    click = None
    for a in sys.argv[3:]:
        if a.startswith("--w="):
            width = int(a.split("=")[1])
        elif a.startswith("--h="):
            height = int(a.split("=")[1])
        elif a.startswith("--wait="):
            wait = float(a.split("=")[1])
        elif a.startswith("--click="):
            click = a.split("=", 1)[1]

    port = 9444
    profile = os.path.join(tempfile.gettempdir(), "netprof_%d" % int(time.time()))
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
        ok = False
        for _ in range(60):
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
    pending = {}
    requests = []

    def pump(timeout=0.2):
        """Read pending WS messages, collect network events for `timeout` seconds."""
        end = time.time() + timeout
        ws.sock.settimeout(0.2)
        while time.time() < end:
            try:
                msg = ws.recv()
            except socket.timeout:
                continue
            except Exception:
                break
            if "id" in msg:
                pending[msg["id"]] = msg
            elif msg.get("method") == "Network.requestWillBeSent":
                p = msg["params"]
                requests.append({
                    "id": p.get("requestId"),
                    "url": p["request"]["url"],
                    "method": p["request"]["method"],
                    "type": p.get("type"),
                    "initiator": (p.get("initiator") or {}).get("type"),
                })
            elif msg.get("method") == "Network.responseReceived":
                p = msg["params"]
                for r in requests:
                    if r["id"] == p.get("requestId"):
                        r["status"] = p["response"].get("status")
                        r["mime"] = p["response"].get("mimeType")
                        r["headers"] = p["response"].get("headers")

    def cmd(method, params=None, timeout=30):
        i[0] += 1
        mid = i[0]
        ws.send({"id": mid, "method": method, "params": params or {}})
        end = time.time() + timeout
        while time.time() < end:
            pump(0.1)
            if mid in pending:
                return pending.pop(mid).get("result", {})
        raise TimeoutError(method)

    cmd("Page.enable")
    cmd("Network.enable")
    cmd("Runtime.enable")
    cmd("Emulation.setDeviceMetricsOverride", {"width": width, "height": height,
                                              "deviceScaleFactor": 1, "mobile": width < 700})
    cmd("Page.navigate", {"url": url})
    t_end = time.time() + wait
    while time.time() < t_end:
        pump(min(1.0, max(0.1, t_end - time.time())))
    if click:
        cmd("Runtime.evaluate", {"expression": click, "awaitPromise": True})
        t_end = time.time() + max(6.0, wait / 3)
        while time.time() < t_end:
            pump(1.0)

    dom = cmd("Runtime.evaluate", {"expression": "document.body.innerText", "returnByValue": True})
    links = cmd("Runtime.evaluate", {
        "expression": "JSON.stringify(Array.from(document.querySelectorAll('a,img,canvas,video'))"
                      ".slice(0,300).map(e=>({tag:e.tagName,text:(e.innerText||'').slice(0,120),"
                      "href:e.href||e.src||'',cls:String(e.className||'').slice(0,120),"
                      "w:e.naturalWidth||e.width||0,h:e.naturalHeight||e.height||0})))",
        "returnByValue": True})
    imgs = cmd("Runtime.evaluate", {
        "expression": "JSON.stringify(Array.from(document.images).slice(0,200).map(i=>({src:i.currentSrc,"
                      "w:i.naturalWidth,h:i.naturalHeight,alt:i.alt})))",
        "returnByValue": True})
    res = cmd("Page.captureScreenshot", {"format": "png", "captureBeyondViewport": bool(full)})
    with open(prefix + ".png", "wb") as f:
        f.write(base64.b64decode(res["data"]))

    out = {
        "url": url,
        "title": cmd("Runtime.evaluate", {"expression": "document.title", "returnByValue": True}).get("result", {}).get("value"),
        "dom_text": (dom.get("result", {}) or {}).get("value"),
        "elements": json.loads((links.get("result", {}) or {}).get("value") or "[]"),
        "images": json.loads((imgs.get("result", {}) or {}).get("value") or "[]"),
        "requests": requests,
    }
    with open(prefix + ".json", "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, indent=1)
    print("saved", prefix + ".json", len(requests), "requests; dom", len(out["dom_text"] or ""))
    print("---- DOM TEXT (first 3000) ----")
    print((out["dom_text"] or "")[:3000])
    try:
        cmd("Browser.close", timeout=5)
    except Exception:
        pass
    proc.terminate()
    return 0


if __name__ == "__main__":
    sys.exit(main())
