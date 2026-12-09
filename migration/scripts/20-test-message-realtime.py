#!/usr/bin/env python3
"""留言板端到端测试：未登录点击发送 + 另一页面自动同步。"""
import json
import os
import subprocess
import tempfile
import time
import urllib.request

from shot import WS

URL = "https://liguijiang.com/yxl/messages"
PORT = 9377
PORT2 = 9378
BROWSER = r"C:\Program Files\Google\Chrome\Application\chrome.exe"
MARK = "REALTIME_%d" % int(time.time())

profile = os.path.join(tempfile.gettempdir(), "msgtest_%d" % int(time.time()))
proc = subprocess.Popen(
    [BROWSER, "--headless=new", "--disable-gpu", "--no-first-run",
     "--no-default-browser-check", "--remote-allow-origins=*",
     "--remote-debugging-port=%d" % PORT, "--user-data-dir=" + profile,
     "--window-size=1280,900", "about:blank"],
    stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


def wait_ready():
    for _ in range(60):
        try:
            urllib.request.urlopen("http://127.0.0.1:%d/json/version" % PORT, timeout=1)
            return True
        except Exception:
            time.sleep(0.3)
    return False


def new_tab():
    url = "http://127.0.0.1:%d/json/new?about:blank" % PORT
    req = urllib.request.Request(url, method="PUT")
    with urllib.request.urlopen(req, timeout=5) as r:
        return json.load(r)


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
    assert wait_ready(), "browser not ready"
    for label in ("viewer", "sender"):
        pass
    # 用两个独立浏览器实例，确保两个页面都处于可见状态（模拟两台设备）
    profile2 = os.path.join(tempfile.gettempdir(), "msgtest2_%d" % int(time.time()))
    proc2 = subprocess.Popen(
        [BROWSER, "--headless=new", "--disable-gpu", "--no-first-run",
         "--no-default-browser-check", "--remote-allow-origins=*",
         "--remote-debugging-port=%d" % PORT2, "--user-data-dir=" + profile2,
         "--window-size=1280,900", URL],
        stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    for _ in range(60):
        try:
            urllib.request.urlopen("http://127.0.0.1:%d/json/version" % PORT2, timeout=1)
            break
        except Exception:
            time.sleep(0.3)
    viewer = json.load(urllib.request.urlopen("http://127.0.0.1:%d/json/list" % PORT2))[0]
    sender = new_tab()
    vc, ve = client(viewer)
    sc, se = client(sender)
    vc("Page.navigate", {"url": URL})
    sc("Page.navigate", {"url": URL})
    time.sleep(9)  # 等待首屏与欢迎动画

    print("1) 未登录时发送按钮状态：", se("""
      (()=>{const t=document.querySelector('textarea');const b=[...document.querySelectorAll('button')]
        .find(x=>x.textContent.includes('发送'));
        return {textarea:!!t, button:!!b, disabledBefore:b?.disabled};})()
    """))

    # 用原生 setter 写入受控 textarea，再派发 input 事件
    print("2) 输入文字后按钮是否可用：", se("""
      (()=>{const t=document.querySelector('textarea');
        const s=Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set;
        s.call(t, %s); t.dispatchEvent(new Event('input',{bubbles:true}));
        const b=[...document.querySelectorAll('button')].find(x=>x.textContent.includes('发送'));
        return {value:t.value, disabledAfter:b?.disabled, minHeight:getComputedStyle(b).minHeight};})()
    """ % json.dumps(MARK)))
    time.sleep(1)

    # 点击发送按钮（模拟手机触摸等价的 click）
    se("""(()=>{const b=[...document.querySelectorAll('button')].find(x=>x.textContent.includes('发送'));
      b.click(); return true;})()""")

    posted = False
    for _ in range(20):
        time.sleep(1)
        if se("document.body.innerText.includes(%s)" % json.dumps(MARK)):
            posted = True
            break
    print("3) 点击发送成功：", posted)

    # 另一页面是否自动出现（不刷新）
    synced = False
    for i in range(10):
        time.sleep(1)
        if ve("document.body.innerText.includes(%s)" % json.dumps(MARK)):
            synced = True
            print("4) 另一页面自动同步耗时：%d 秒" % (i + 1))
            break
    print("4) 另一页面自动同步：", synced)

    print("viewer visibility:", ve("document.visibilityState"))
    print("RESULT:", "PASS" if posted and synced else "FAIL", MARK)
finally:
    for p in (proc, proc2 if 'proc2' in locals() else None):
        if p is None: continue
        p.terminate()
        try:
            p.wait(timeout=8)
        except Exception:
            p.kill()
