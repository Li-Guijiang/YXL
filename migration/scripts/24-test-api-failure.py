#!/usr/bin/env python3
"""复现：留言 → 刷新 → 是否仍可见。"""
import json, os, subprocess, tempfile, time, urllib.request
from shot import WS

URL = "https://liguijiang.com/yxl/messages"
MARK = "RELOAD_%d" % int(time.time())
PORT = 9384
BROWSER = r"C:\Program Files\Google\Chrome\Application\chrome.exe"
profile = os.path.join(tempfile.gettempdir(), "reload_%d" % int(time.time()))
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
    requests = {}

    def cmd(method, params=None):
        seq[0] += 1
        mid = seq[0]
        ws.send({"id": mid, "method": method, "params": params or {}})
        end = time.time() + 30
        while time.time() < end:
            m = ws.recv()
            if m.get("method") == "Network.responseReceived":
                r = m["params"]["response"]
                if "/api/messages" in r["url"]:
                    requests[r["url"]] = r["status"]
            if m.get("id") == mid:
                return m.get("result", {})
        raise TimeoutError(method)

    def ev(expr):
        r = cmd("Runtime.evaluate", {"expression": expr, "returnByValue": True})
        return r.get("result", {}).get("value")

    cmd("Page.enable"); cmd("Runtime.enable"); cmd("Network.enable")
    cmd("Page.navigate", {"url": URL})
    time.sleep(9)
    print("初始历史可见:", ev("document.body.innerText.includes('hello')"))

    ev("""(()=>{const t=document.querySelector('textarea');
      const s=Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set;
      s.call(t,%s); t.dispatchEvent(new Event('input',{bubbles:true}));
      [...document.querySelectorAll('button')].find(x=>x.textContent.includes('发送')).click(); return true;})()""" % json.dumps(MARK))
    for _ in range(15):
        time.sleep(1)
        if ev("document.body.innerText.includes(%s)" % json.dumps(MARK)):
            break
    print("发帖后可见:", ev("document.body.innerText.includes(%s)" % json.dumps(MARK)))

    cmd("Network.setBlockedURLs", {"urls": ["*api/messages*"]})
    cmd("Page.reload")
    time.sleep(10)
    print("刷新后可见:", ev("document.body.innerText.includes(%s)" % json.dumps(MARK)))
    print("接口不可用时本设备留言可见:", ev("document.body.innerText.includes(%s)" % json.dumps(MARK)))
    print("刷新后空状态:", ev("document.body.innerText.includes('还没有留言')"))
    print("刷新后加载失败:", ev("document.body.innerText.includes('留言加载失败')"))
    print("API 请求:", json.dumps(requests, ensure_ascii=False)[:400])
finally:
    proc.terminate()
    try:
        proc.wait(timeout=8)
    except Exception:
        proc.kill()
