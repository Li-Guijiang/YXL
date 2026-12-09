#!/usr/bin/env python3
"""逐页 404 扫描：用无头浏览器访问每个路由，监听全部网络响应，
统计状态码 >=400 的请求（含客户端 RSC 与静态资源）。"""
import base64
import json
import os
import struct
import subprocess
import sys
import tempfile
import time
import urllib.request

from shot import WS  # 复用最小 WebSocket 客户端


def main():
    routes = sys.argv[1:]
    port = 9345
    browser = r"C:\Program Files\Google\Chrome\Application\chrome.exe"
    profile = os.path.join(tempfile.gettempdir(), "probe_%d" % int(time.time()))
    proc = subprocess.Popen(
        [browser, "--headless=new", "--disable-gpu", "--no-first-run",
         "--no-default-browser-check", "--remote-allow-origins=*",
         "--remote-debugging-port=%d" % port, "--user-data-dir=" + profile,
         "--window-size=1366,900", "about:blank"],
        stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

    for _ in range(60):
        try:
            with urllib.request.urlopen("http://127.0.0.1:%d/json/version" % port, timeout=1):
                break
        except Exception:
            time.sleep(0.3)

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
        time.sleep(0.3)

    ws = WS(target["webSocketDebuggerUrl"])
    seq = [0]
    pending = []

    def cmd(method, params=None, timeout=40):
        seq[0] += 1
        mid = seq[0]
        ws.send({"id": mid, "method": method, "params": params or {}})
        end = time.time() + timeout
        while time.time() < end:
            msg = ws.recv()
            if msg.get("id") == mid:
                return msg.get("result", {})
            if msg.get("method"):
                pending.append(msg)
        raise TimeoutError(method)

    cmd("Network.enable")
    cmd("Page.enable")

    all_bad = {}
    total_req = 0

    for route in routes:
        pending.clear()
        cmd("Page.navigate", {"url": route})
        time.sleep(3.5)
        # 触发一次站内跳转，验证客户端路由与 RSC 请求
        cmd("Runtime.evaluate", {"expression": "window.scrollTo(0, document.body.scrollHeight)"})
        time.sleep(1.2)

        bad = []
        n = 0
        # requestId -> url，用于把被取消/失败的请求还原成可读地址
        req_urls = {}
        for ev in pending:
            m = ev.get("method")
            p = ev.get("params", {})
            if m == "Network.requestWillBeSent":
                rid = p.get("requestId")
                if rid:
                    req_urls[rid] = p.get("request", {}).get("url", "")
        for ev in pending:
            m = ev.get("method")
            p = ev.get("params", {})
            if m == "Network.responseReceived":
                resp = p.get("response", {})
                n += 1
                if resp.get("status", 0) >= 400:
                    bad.append((resp.get("status"), resp.get("url", "")[:110]))
            elif m == "Network.loadingFailed":
                url = req_urls.get(p.get("requestId", ""), "")
                err = p.get("errorText", "")
                # ERR_ABORTED 多为懒加载或导航取消，单独标注以便区分
                tag = "ABORTED" if err == "net::ERR_ABORTED" else "FAILED"
                bad.append((tag, (url or err)[:110]))
        total_req += n
        if bad:
            all_bad[route] = bad
            print("%-40s %d 个请求  异常 %d" % (route, n, len(bad)))
            for b in bad[:6]:
                print("    ", b[0], b[1])
        else:
            print("%-40s %d 个请求  全部正常" % (route, n))

    print("\n合计请求 %d 个，异常路由 %d 个" % (total_req, len(all_bad)))
    try:
        cmd("Browser.close", timeout=5)
    except Exception:
        pass
    proc.terminate()
    return 1 if all_bad else 0


if __name__ == "__main__":
    sys.exit(main())
