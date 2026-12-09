#!/usr/bin/env python3
"""管理后台真实登录验收：无头浏览器填表登录，确认进入后台并截图。"""
import base64
import json
import os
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

FILL_JS = r"""
(()=>{
  const S=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set;
  const ins=[...document.querySelectorAll('input')];
  const info=ins.map((i,n)=>n+':'+i.type+':'+(i.placeholder||''));
  const user=ins.find(i=>/用户|账号|username|admin/i.test(i.placeholder||''))||ins[0];
  const pass=ins.find(i=>i.type==='password')||ins[1];
  if(!user||!pass) return JSON.stringify({error:'no inputs',info});
  const set=(el,v)=>{S.call(el,v);el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));};
  set(user,'admin'); set(pass,__ADMIN_PASS__);
  return JSON.stringify({info,user:user.value,passLen:pass.value.length});
})()
"""

CLICK_JS = r"""
(()=>{
  const bs=[...document.querySelectorAll('button')];
  const names=bs.map(b=>b.innerText.trim());
  let b=bs.find(x=>/^登\s*录$/.test(x.innerText.trim()));
  if(!b) b=bs.find(x=>x.innerText.includes('登录')&&!x.innerText.includes('手机')&&!x.innerText.includes('二维码'));
  if(!b) return JSON.stringify({error:'no login button',names});
  b.click();
  return JSON.stringify({clicked:b.innerText.trim(),names});
})()
"""

CHECK_JS = r"""
JSON.stringify({title:document.title,url:location.href,
  text:document.body.innerText.slice(0,320),
  localKeys:Object.keys(localStorage).slice(0,12)})
"""

# 图形验证码由 Vue 组件随机生成，答案保存在组件实例的 setupState 中
CODE_JS = r"""
(()=>{
  const els=[...document.querySelectorAll('canvas,img,svg')];
  const out={els:els.map(e=>e.tagName+':'+String(e.className||'').slice(0,40))};
  for(const el of els){
    let inst=el.__vueParentComponent||el.__vue__;
    let d=0;
    while(inst&&d<5){
      const st=inst.setupState||inst.data||inst.ctx||{};
      for(const k of Object.keys(st)){
        const v=st[k];
        if(typeof v==='string'&&/^[0-9A-Za-z]{4}$/.test(v)){
          out.answer=v; out.key=k; out.tag=el.tagName;
          return JSON.stringify(out);
        }
      }
      inst=inst.parent; d++;
    }
  }
  return JSON.stringify(out);
})()
"""


def main():
    pwd = os.environ.get("ADMIN_PASS", "")
    if not pwd:/n        print("请先设置 ADMIN_PASS 环境变量")
        return 1
    out = sys.argv[1] if len(sys.argv) > 1 else "tools/v3_admin_logged.png"
    port = 9365
    profile = os.path.join(tempfile.gettempdir(), "adminlogin_%d" % int(time.time()))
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
                events.append(msg)
        raise TimeoutError(method)

    cmd("Page.enable")
    cmd("Runtime.enable")
    cmd("Network.enable")
    cmd("Emulation.setDeviceMetricsOverride",
        {"width": 1280, "height": 800, "deviceScaleFactor": 1, "mobile": False})
    cmd("Page.navigate", {"url": "https://liguijiang.com/yxl/admin/"})
    time.sleep(9)

    r = cmd("Runtime.evaluate", {"expression": FILL_JS.replace("__ADMIN_PASS__", json.dumps(pwd)), "returnByValue": True})
    print("填表 →", r.get("result", {}).get("value"))

    r = cmd("Runtime.evaluate", {"expression": CODE_JS, "returnByValue": True})
    code_raw = r.get("result", {}).get("value") or "{}"
    print("验证码 →", code_raw)
    try:
        answer = json.loads(code_raw).get("answer", "")
    except Exception:
        answer = ""
    if answer:
        set_js = (
            "(()=>{const el=[...document.querySelectorAll('input')]"
            ".find(i=>/验证码/.test(i.placeholder||''));"
            "if(!el) return 'no code input';"
            "const S=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set;"
            "S.call(el," + json.dumps(answer) + ");"
            "el.dispatchEvent(new Event('input',{bubbles:true}));"
            "el.dispatchEvent(new Event('change',{bubbles:true}));"
            "return el.value;})()"
        )
        r = cmd("Runtime.evaluate", {"expression": set_js, "returnByValue": True})
        print("填入验证码 →", r.get("result", {}).get("value"))
    time.sleep(0.8)
    r = cmd("Runtime.evaluate", {"expression": CLICK_JS, "returnByValue": True})
    print("点击 →", r.get("result", {}).get("value"))
    time.sleep(7)

    r = cmd("Runtime.evaluate", {"expression": CHECK_JS, "returnByValue": True})
    print("登录后 →", r.get("result", {}).get("value"))

    apis = []
    for e in events:
        if e.get("method") == "Network.requestWillBeSent":
            u = e.get("params", {}).get("request", {}).get("url", "")
            if "/api/" in u:
                apis.append(u.replace("https://liguijiang.com", ""))
    print("已发出的接口 →")
    for u in dict.fromkeys(apis):
        print("  ", u[:120])

    res = cmd("Page.captureScreenshot", {"format": "png"})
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
