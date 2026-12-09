#!/usr/bin/env python3
"""验证留言持久化与头像选择器预览。"""
import json, os, subprocess, tempfile, time, urllib.request
from shot import WS

URL = "https://liguijiang.com/yxl/messages"
AVATAR = "/yxl/uploads/avatar_9bc2780f45b44978ae5ace087d033b24.webp"
PORT = 9382
BROWSER = r"C:\Program Files\Google\Chrome\Application\chrome.exe"
profile = os.path.join(tempfile.gettempdir(), "prev_%d" % int(time.time()))
proc = subprocess.Popen(
    [BROWSER, "--headless=new", "--disable-gpu", "--no-first-run",
     "--no-default-browser-check", "--remote-allow-origins=*",
     "--remote-debugging-port=%d" % PORT, "--user-data-dir=" + profile,
     "--window-size=1280,900", "about:blank"],
    stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
try:
    for _ in range(60):
        try:
            urllib.request.urlopen("http://127.0.0.1:%d/json/version" % PORT, timeout=1)
            break
        except Exception:
            time.sleep(0.3)
    tab = json.load(urllib.request.urlopen("http://127.0.0.1:%d/json/list" % PORT))[0]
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
        return cmd("Runtime.evaluate", {"expression": expr, "returnByValue": True}).get("result", {}).get("value")

    cmd("Page.enable"); cmd("Runtime.enable")
    cmd("Page.navigate", {"url": URL})
    time.sleep(9)

    print("1) 历史留言可见:", ev("document.body.innerText.includes('hello')"))
    print("2) 未误显示空状态:", ev("!document.body.innerText.includes('还没有留言')"))

    ev("localStorage.setItem('yxl_avatar', %s)" % json.dumps(AVATAR))
    cmd("Page.reload")
    time.sleep(9)
    print("3) 自定义头像预览:", ev("""
      (()=>{const i=document.querySelector('img[alt="当前头像预览"]');return i?i.src:null;})()
    """))

    ev("document.querySelectorAll('[aria-label^=\"选择头像\"]')[5].click()")
    time.sleep(1)
    print("4) 选择预设后预览更新:", ev("""
      (()=>{const i=document.querySelector('img[alt="当前头像预览"]');return i?i.src.slice(0,32):null;})()
    """))
finally:
    proc.terminate()
    try:
        proc.wait(timeout=8)
    except Exception:
        proc.kill()
