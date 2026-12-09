#!/usr/bin/env python3
"""管理后台加载诊断：捕获控制台异常、日志、网络失败，并输出最终 DOM 状态。"""
import base64
import json
import os
import socket
import subprocess
import sys
import tempfile
import time
import urllib.request

from shot import WS

BROWSERS = [
    r"C:\Program Files\Google\Chrome\Application\chrome.exe",
    r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
]


def main():
    url = sys.argv[1] if len(sys.argv) > 1 else "https://liguijiang.com/yxl/admin/"
    port = 9355
    profile = os.path.join(tempfile.gettempdir(), "admindiag_%d" % int(time.time()))
    proc = None
    for exe in BROWSERS:
        if not os.path.exists(exe):
            continue
        proc = subprocess.Popen(
            [exe, "--headless=new", "--disable-gpu", "--no-first-run",
             "--no-default-browser-check", "--remote-allow-origins=*",
             "--remote-debugging-port=%d" % port, "--user-data-dir=" + profile,
             "--window-size=1280,800", "about:blank"],
            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        ok = False
        for _ in range(40):
            try:
                urllib.request.urlopen("http://127.0.0.1:%d/json/version" % port, timeout=1)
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
    seq = [0]
    events = []

    def cmd(method, params=None, timeout=30):
        seq[0] += 1
        mid = seq[0]
        ws.send({"id": mid, "method": method, "params": params or {}})
        end = time.time() + timeout
        while time.time() < end:
            msg = ws.recv()
            if msg.get("id") == mid:
                return msg.get("result", {})
            if msg.get("method"):
                events.append(msg)
        raise TimeoutError(method)

    cmd("Runtime.enable")
    cmd("Log.enable")
    cmd("Network.enable")
    cmd("Page.enable")
    cmd("Page.navigate", {"url": url})

    ws.sock.settimeout(0.4)
    end = time.time() + 12
    while time.time() < end:
        try:
            m = ws.recv()
            if m.get("method"):
                events.append(m)
        except socket.timeout:
            continue
        except Exception:
            break
    ws.sock.settimeout(30)

    print("=== 控制台异常 ===")
    n = 0
    for e in events:
        p = e.get("params", {})
        m = e.get("method")
        if m == "Runtime.exceptionThrown":
            d = p.get("exceptionDetails", {})
            desc = (d.get("exception") or {}).get("description") or d.get("text")
            print("  EXCEPTION:", str(desc)[:400])
            n += 1
        elif m == "Log.entryAdded":
            en = p.get("entry", {})
            if en.get("level") in ("error", "warning"):
                print("  LOG[%s]: %s" % (en.get("level"), str(en.get("text"))[:300]))
                n += 1
        elif m == "Runtime.consoleAPICalled" and p.get("type") == "error":
            args = " ".join(str(a.get("value") or a.get("description") or "") for a in p.get("args", []))
            print("  CONSOLE:", args[:300])
            n += 1
    if n == 0:
        print("  无")

    print("=== 网络异常 ===")
    bad = 0
    for e in events:
        p = e.get("params", {})
        m = e.get("method")
        if m == "Network.responseReceived":
            r = p.get("response", {})
            if r.get("status", 0) >= 400:
                print("  HTTP", r.get("status"), r.get("url", "")[:140])
                bad += 1
        elif m == "Network.loadingFailed":
            print("  FAILED", p.get("errorText"), p.get("type", ""))
            bad += 1
    if bad == 0:
        print("  无")

    r = cmd("Runtime.evaluate", {
        "expression": "JSON.stringify({title:document.title,ready:document.readyState,"
                      "appLen:(document.getElementById('app')||{}).innerHTML?.length,"
                      "inputs:document.querySelectorAll('input').length,"
                      "text:document.body.innerText.slice(0,200)})",
        "returnByValue": True})
    print("=== 最终 DOM ===")
    print(" ", r.get("result", {}).get("value"))

    try:
        cmd("Browser.close", timeout=5)
    except Exception:
        pass
    proc.terminate()
    return 0


if __name__ == "__main__":
    sys.exit(main())
