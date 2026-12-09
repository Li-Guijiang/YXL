#!/usr/bin/env python3
"""留言头像、时间与设备级删除权限端到端测试。"""
import json
import os
import subprocess
import tempfile
import time
import urllib.request

from shot import WS

URL = "https://liguijiang.com/yxl/messages"
TOKEN_A = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
TOKEN_B = "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb"
MARK = "AVATAR_E2E_%d" % int(time.time())
PORTS = [9380, 9381]
BROWSER = r"C:\Program Files\Google\Chrome\Application\chrome.exe"
procs = []


def launch(port):
    profile = os.path.join(tempfile.gettempdir(), "avtest_%d_%d" % (port, int(time.time())))
    p = subprocess.Popen(
        [BROWSER, "--headless=new", "--disable-gpu", "--no-first-run",
         "--no-default-browser-check", "--remote-allow-origins=*",
         "--remote-debugging-port=%d" % port, "--user-data-dir=" + profile,
         "--window-size=1280,900", "about:blank"],
        stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    procs.append(p)
    for _ in range(60):
        try:
            urllib.request.urlopen("http://127.0.0.1:%d/json/version" % port, timeout=1)
            break
        except Exception:
            time.sleep(0.3)
    tabs = json.load(urllib.request.urlopen("http://127.0.0.1:%d/json/list" % port))
    return tabs[0]


def client(tab):
    ws = WS(tab["webSocketDebuggerUrl"])
    seq = [0]

    def cmd(method, params=None):
        seq[0] += 1
        mid = seq[0]
        ws.send({"id": mid, "method": method, "params": params or {}})
        end = time.time() + 30
        while time.time() < end:
            m = ws.recv()
            if m.get("id") == mid:
                return m.get("result", {})
        raise TimeoutError(method)

    def ev(expr):
        r = cmd("Runtime.evaluate", {"expression": expr, "returnByValue": True,
                                     "awaitPromise": True})
        return r.get("result", {}).get("value")

    cmd("Page.enable")
    cmd("Runtime.enable")
    return cmd, ev


try:
    a = client(launch(PORTS[0]))
    b = client(launch(PORTS[1]))
    for c, token in ((a, TOKEN_A), (b, TOKEN_B)):
        c[0]("Page.navigate", {"url": URL})
        time.sleep(9)
        c[1]("localStorage.setItem('yxl_device_token', %s)" % json.dumps(token))
        c[0]("Page.reload")
        time.sleep(9)

    presets = a[1]("document.querySelectorAll('[aria-label^=\"选择头像\"]').length")
    print("1) 预设头像数量:", presets)

    a[1]("document.querySelectorAll('[aria-label^=\"选择头像\"]')[3].click()")
    a[1]("""(()=>{const t=document.querySelector('textarea');
      const s=Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set;
      s.call(t,%s); t.dispatchEvent(new Event('input',{bubbles:true}));
      [...document.querySelectorAll('button')].find(x=>x.textContent.includes('发送')).click();
      return true;})()""" % json.dumps(MARK))

    posted = False
    for _ in range(15):
        time.sleep(1)
        if a[1]("document.body.innerText.includes(%s)" % json.dumps(MARK)):
            posted = True
            break
    print("2) 发送成功:", posted)
    print("3) A 页面可见删除按钮:", a[1](
        "(()=>{const cards=[...document.querySelectorAll('div')].filter(d=>d.innerText.includes(%s));"
        "return cards.some(d=>d.innerText.includes('删除'));})()" % json.dumps(MARK)))
    print("4) 预设头像已渲染:", a[1]("""
      (()=>{const imgs=[...document.querySelectorAll('img')];
      return imgs.some(i=>i.src.startsWith('data:image/svg+xml'));})()
    """))
    print("5) 完整时间已显示:", a[1]("/20\\d{2}-\\d{2}-\\d{2} \\d{2}:\\d{2}/.test(document.body.innerText)"))

    synced = False
    for _ in range(10):
        time.sleep(1)
        if b[1]("document.body.innerText.includes(%s)" % json.dumps(MARK)):
            synced = True
            break
    print("6) B 页面自动同步:", synced)
    print("7) B 页面无删除按钮:", b[1]("""
      (()=>{const cards=[...document.querySelectorAll('div')].filter(d=>d.innerText.includes(%s));
      return !cards.some(d=>d.innerText.includes('删除'));})()
    """ % json.dumps(MARK)))

    req = urllib.request.Request(
        "https://liguijiang.com/yxl/api/messages", method="POST",
        data=json.dumps({"content": MARK, "owner_token": TOKEN_A}).encode(),
        headers={"Content-Type": "application/json"})
    mid = json.load(urllib.request.urlopen(req))["id"]
    req2 = urllib.request.Request(
        "https://liguijiang.com/yxl/api/messages/%d" % mid, method="DELETE",
        headers={"X-Device-Token": TOKEN_B})
    try:
        urllib.request.urlopen(req2)
        code = 200
    except urllib.error.HTTPError as e:
        code = e.code
    print("8) 其他设备删除返回:", code, "(期望 403)")
    print("RESULT:", "PASS" if all([posted, synced, presets == 12, code == 403]) else "FAIL", MARK)
finally:
    for p in procs:
        p.terminate()
        try:
            p.wait(timeout=8)
        except Exception:
            p.kill()
