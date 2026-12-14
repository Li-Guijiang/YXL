#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""开发者公告 + 开发者页 端到端验收（CDP，无头 Chrome）。"""
import base64
import json
import os
import socket
import struct
import subprocess
import tempfile
import time
import urllib.request

BASE = "https://liguijiang.com/yxl"
OUT = r"D:\WorkBuddy\2026-12-08-23-15-49\tools\dev_e2e"
os.makedirs(OUT, exist_ok=True)
CHROME = r"C:\Program Files\Google\Chrome\Application\chrome.exe"


class WS:
    def __init__(self, url):
        rest = url[5:]
        hostport, path = rest.split("/", 1)
        host, port = hostport.split(":")
        self.sock = socket.create_connection((host, int(port)), timeout=30)
        key = base64.b64encode(os.urandom(16)).decode()
        self.sock.sendall((f"GET /{path} HTTP/1.1\r\nHost: {hostport}\r\nUpgrade: websocket\r\n"
                           f"Connection: Upgrade\r\nSec-WebSocket-Key: {key}\r\nSec-WebSocket-Version: 13\r\n\r\n").encode())
        buf = b""
        while b"\r\n\r\n" not in buf:
            buf += self.sock.recv(4096)
        self.buf = b""

    def _recv(self, n):
        while len(self.buf) < n:
            c = self.sock.recv(65536)
            if not c:
                raise ConnectionError("closed")
            self.buf += c
        out, self.buf = self.buf[:n], self.buf[n:]
        return out

    def send(self, obj):
        data = json.dumps(obj).encode()
        h = bytearray([0x81])
        ln = len(data)
        if ln < 126:
            h.append(0x80 | ln)
        elif ln < 65536:
            h.append(0x80 | 126)
            h += struct.pack("!H", ln)
        else:
            h.append(0x80 | 127)
            h += struct.pack("!Q", ln)
        m = os.urandom(4)
        h += m
        self.sock.sendall(bytes(h) + bytes(b ^ m[i % 4] for i, b in enumerate(data)))

    def recv(self):
        while True:
            b1, b2 = self._recv(2)
            op = b1 & 0x0F
            ln = b2 & 0x7F
            if ln == 126:
                ln = struct.unpack("!H", self._recv(2))[0]
            elif ln == 127:
                ln = struct.unpack("!Q", self._recv(8))[0]
            p = self._recv(ln)
            if op == 0x9:
                self.sock.sendall(b"\x8a\x80" + os.urandom(4))
                continue
            if op in (1, 2):
                return json.loads(p.decode("utf-8", "replace"))


class CDP:
    def __init__(self, width=1440, height=900):
        port = 9531
        profile = os.path.join(tempfile.gettempdir(), "deve2e_%d" % int(time.time()))
        self.proc = subprocess.Popen(
            [CHROME, "--headless=new", "--disable-gpu", "--hide-scrollbars", "--no-first-run",
             "--no-default-browser-check", "--remote-allow-origins=*",
             "--remote-debugging-port=%d" % port, "--user-data-dir=" + profile,
             "--window-size=%d,%d" % (width, height), "about:blank"],
            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        target = None
        for _ in range(100):
            try:
                with urllib.request.urlopen("http://127.0.0.1:%d/json/list" % port, timeout=2) as r:
                    for t in json.load(r):
                        if t.get("type") == "page":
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
        self.errors = []
        self.cmd("Page.enable")
        self.cmd("Runtime.enable")
        self.cmd("Network.enable")
        self.cmd("Emulation.setDeviceMetricsOverride", {"width": width, "height": height,
                                                        "deviceScaleFactor": 1, "mobile": width < 700})

    def pump(self, t=0.2):
        end = time.time() + t
        self.ws.sock.settimeout(0.2)
        while time.time() < end:
            try:
                m = self.ws.recv()
            except socket.timeout:
                continue
            except Exception:
                return
            if "id" in m:
                self.pending[m["id"]] = m
            elif m.get("method") in ("Runtime.exceptionThrown", "Log.entryAdded"):
                self.errors.append(json.dumps(m.get("params", {}))[:500])

    def cmd(self, method, params=None, timeout=60):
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

    def wait(self, expr, timeout=30, interval=0.3):
        end = time.time() + timeout
        while time.time() < end:
            try:
                if self.ev(expr):
                    return True
            except Exception:
                pass
            time.sleep(interval)
        return False

    def shot(self, name, full=False):
        r = self.cmd("Page.captureScreenshot", {"format": "png", "captureBeyondViewport": full}, timeout=120)
        p = os.path.join(OUT, name + ".png")
        open(p, "wb").write(base64.b64decode(r["data"]))
        print("  shot:", name, flush=True)

    def nav(self, url):
        self.cmd("Page.navigate", {"url": url})

    def click_text(self, text, tag="button"):
        return bool(self.ev(
            "(()=>{const el=[...document.querySelectorAll('%s')].find(e=>(e.textContent||'').includes(%s)); if(!el) return false; el.click(); return true;})()"
            % (tag, json.dumps(text))))

    def close(self):
        try:
            self.cmd("Browser.close", timeout=5)
        except Exception:
            pass
        self.proc.terminate()


results = []


def check(name, ok, detail=""):
    results.append((name, bool(ok), detail))
    print(("PASS " if ok else "FAIL ") + name + (("  " + str(detail)) if detail != "" else ""), flush=True)


def main():
    c = CDP()
    try:
        # ========== 1. 桌面首页 & 公告 ==========
        print("\n[1] 桌面首页 · 公告自动弹出 + 公告留言板", flush=True)
        c.nav(BASE + "/")
        time.sleep(2)
        # 模拟旧版留下的 3 天抑制记录，新版本应忽略它
        c.ev("localStorage.setItem('yxl-dev-notice-2026-12', String(Date.now())); sessionStorage.removeItem('yxl-dev-notice-session-v2')")
        c.nav(BASE + "/")
        ok_popup = c.wait("!!document.querySelector('[role=\"dialog\"]') && document.body.innerText.includes('Dream👀 · 开发者')", 25)
        check("公告自动弹出（不再受旧 3 天规则限制）", ok_popup)
        time.sleep(1.6)
        c.shot("01_popup_line1")

        # 留言板应一眼可见，并可提交留言
        board_visible = c.ev("!!document.querySelector('#dev-notice-board') && document.body.innerText.includes('公告留言板')")
        check("弹窗内展示公告专属留言板", bool(board_visible))
        c.ev("""(()=>{const el=document.querySelector('input[aria-label="昵称"]'); if(!el) return false; el.focus(); return true;})()""")
        c.cmd("Input.insertText", {"text": "E2E访客"})
        c.ev("""(()=>{const el=document.querySelector('input[aria-label="留言内容"]'); if(!el) return false; el.focus(); return true;})()""")
        c.cmd("Input.insertText", {"text": "E2E自检：期待这个游戏上线！"})
        c.ev("""(()=>{const b=document.querySelector('button[aria-label="发送留言"]'); if(!b) return false; b.click(); return true;})()""")
        posted = c.wait("document.body.innerText.includes('E2E自检：期待这个游戏上线！')", 20)
        check("提交公告留言成功并即时显示", bool(posted))
        time.sleep(0.7)
        c.shot("02a_announcement_board")
        api_persist = c.ev("fetch('/yxl/api/notice-messages?_t='+Date.now()).then(r=>r.json()).then(d=>JSON.stringify(d.map(x=>x.content)))")
        check("留言已写入服务端并持久化", "E2E自检" in (api_persist or ""))

        # 点击对话框推进直到出现选择
        for _ in range(10):
            if c.ev("document.body.innerText.includes('期待一下')"):
                break
            c.ev("""(()=>{const el=[...document.querySelectorAll('div')].find(d=>String(d.className).includes('cursor-pointer') && d.textContent.includes('Dream👀')); if(el){el.click(); return true;} return false;})()""")
            time.sleep(0.45)
        ok_choices = c.ev("document.body.innerText.includes('期待一下') && document.body.innerText.includes('认识开发者')")
        check("打字机推进 + 出现选择按钮", bool(ok_choices))
        popup_avatar = c.ev("""(()=>{const d=document.querySelector('[role="dialog"]'); return !!d && [...d.querySelectorAll('img')].some(i=>(i.currentSrc||i.src).includes('avatar-moe'));})()""")
        check("公告名字牌使用 Q 版头像（图一）", bool(popup_avatar))
        popup_privacy = c.ev("""(()=>{const d=document.querySelector('[role="dialog"]'); return !!d && !d.innerText.includes('李贵江');})()""")
        check("公告使用网名 Dream👀 而非真名", bool(popup_privacy))
        c.shot("02_popup_choices")

        # ========== 2. 进入开发者页 ==========
        print("\n[2] 开发者页", flush=True)
        check("点击「认识开发者」跳转", c.click_text("认识开发者"))
        ok_url = c.wait("location.pathname.includes('/developer')", 15)
        check("URL 为 /yxl/developer", ok_url, c.ev("location.pathname"))
        time.sleep(2.2)
        c.shot("03_developer_hero")
        has_name = c.ev("document.body.innerText.includes('李贵江') && document.body.innerText.includes('Li-Guijiang')")
        check("展示姓名与 GitHub 账号", bool(has_name))
        has_nick = c.ev("document.body.innerText.includes('Dream👀')")
        check("开发者页标注网名 Dream👀", bool(has_nick))
        real_count = c.ev("document.body.innerText.split('李贵江').length - 1")
        check("真名全页只出现一次（标题处）", real_count == 1, f"count={real_count}")
        no_school = c.ev("!document.body.innerText.includes('贵州职业技术学院') && !document.body.innerText.includes('信息工程学院')")
        check("页面不包含学校信息", bool(no_school))
        no_yxl = c.ev("!document.body.innerText.includes('杨小丽')")
        check("开发者页不提及杨小丽", bool(no_yxl))
        has_contact = c.ev("document.body.innerText.includes('599575094') && document.body.innerText.includes('BlueArchive46BA')")
        check("展示 QQ 与微信号", bool(has_contact))
        has_github = c.ev("!!document.querySelector('a[href=\"https://github.com/Li-Guijiang\"]')")
        check("GitHub 链接指向个人主页", bool(has_github))
        avatar_ok = c.ev("""(()=>{const im=[...document.images].find(i=>(i.currentSrc||i.src).includes('developer/avatar-real')); return !!im && im.complete && im.naturalWidth>0;})()""")
        check("开发者页本人介绍使用图二头像", bool(avatar_ok))
        no_id_photo = c.ev("""(![...document.images].some(i=>(i.currentSrc||i.src).includes('avatar.jpg')))""")
        check("页面不再出现证件照头像", bool(no_id_photo))
        old_status = c.ev("fetch('/yxl/images/developer/avatar.jpg').then(r=>r.status).catch(()=>0)")
        check("旧证件照文件已从服务器移除（404）", old_status == 404, f"status={old_status}")
        c.shot("04_developer_full", full=True)
        has_game = c.ev("document.body.innerText.includes('PROJECT YXL-01') && document.body.innerText.includes('拾光')")
        check("展示游戏企划板块", bool(has_game))
        has_skills = c.ev("document.body.innerText.includes('技术栈') && document.body.innerText.includes('Next.js 16')")
        check("展示技术栈", bool(has_skills))

        # 复制按钮（QQ）
        c.click_text("QQ 599575094")
        time.sleep(0.8)
        toast_ok = c.ev("document.body.innerText.includes('已复制')")
        check("QQ 点击复制并提示", bool(toast_ok))

        # ========== 3. 首页横幅 & 公告不重复 ==========
        print("\n[3] 首页开发者横幅", flush=True)
        c.nav(BASE + "/")
        time.sleep(2.5)
        auto_again = c.ev("document.body.innerText.includes(\"DEVELOPER'S LETTER\") && document.body.innerText.includes('期待一下')")
        check("同一浏览会话内不再重复弹出", not auto_again)
        spotlight = c.ev("document.body.innerText.includes('开发者正在筹备一款剧情 RPG 小游戏')")
        check("首页显示开发者企划横幅", bool(spotlight))
        moe_spot = c.ev("""(()=>[...document.images].some(i=>(i.currentSrc||i.src).includes('avatar-moe')))()""")
        check("首页横幅使用图一头像", bool(moe_spot))
        spot_count = c.wait("document.body.innerText.includes('条公告留言')", 10)
        check("首页横幅显示公告留言数量", bool(spot_count))
        home_real = c.ev("document.body.innerText.includes('李贵江')")
        check("首页不出现真名", not home_real)
        c.shot("05_home_spotlight")
        check("点击横幅「查看公告」可重开", c.click_text("查看公告"))
        ok_reopen = c.wait("document.body.innerText.includes('Dream👀 · 开发者')", 10)
        check("公告可手动重新打开", ok_reopen)
        time.sleep(0.8)
        c.shot("06_popup_reopen")
        c.ev("(()=>{const b=document.querySelector('button[aria-label=\"关闭公告\"]'); if(b) b.click(); return true;})()")
        time.sleep(0.5)

        # ========== 4. 导航宽度 & 页脚 ==========
        print("\n[4] 导航与页脚", flush=True)
        nav_ok = c.ev("""(()=>{const links=[...document.querySelectorAll('nav a')].map(a=>a.textContent.trim());
          return links.includes('开发者') && links.includes('关于');})()""")
        check("导航包含「开发者」", bool(nav_ok))
        c.cmd("Emulation.setDeviceMetricsOverride", {"width": 1280, "height": 800, "deviceScaleFactor": 1, "mobile": False})
        c.nav(BASE + "/")
        time.sleep(2.5)
        nav_overflow = c.ev("""(()=>{const nav=[...document.querySelectorAll('nav a')]; if(!nav.length) return -1;
          const box=nav[0].closest('div').parentElement; return Math.round(box.getBoundingClientRect().width) - Math.round(box.scrollWidth);})()""")
        c.shot("07_nav_1280")
        check("1280 宽度导航不溢出", (nav_overflow or 0) >= -1, f"diff={nav_overflow}px")
        footer_ok = c.ev("document.body.innerText.includes('设计开发 · Dream👀')")
        check("页脚显示开发者署名", bool(footer_ok))

        # ========== 5. 关于页开发者名片 ==========
        print("\n[5] 关于页", flush=True)
        c.nav(BASE + "/about")
        time.sleep(2.2)
        about_ok = c.wait(
            "!!document.querySelector('a[href=\"/yxl/developer\"]') && document.body.innerText.includes('BEHIND THIS SITE')",
            15,
        )
        check("关于页展示开发者名片", bool(about_ok))
        about_moe = c.ev("""(()=>[...document.images].some(i=>(i.currentSrc||i.src).includes('avatar-moe')))()""")
        check("关于页名片使用图一头像", bool(about_moe))
        about_nick = c.ev("document.body.innerText.includes('Dream👀')")
        check("关于页使用网名 Dream👀", bool(about_nick))
        c.ev("window.scrollTo(0, document.body.scrollHeight)")
        time.sleep(0.8)
        c.shot("08_about_devcard")

        # ========== 6. 移动端 ==========
        print("\n[6] 移动端", flush=True)
        c.cmd("Emulation.setDeviceMetricsOverride", {"width": 430, "height": 932, "deviceScaleFactor": 2, "mobile": True})
        c.nav(BASE + "/")
        c.ev("sessionStorage.removeItem('yxl-dev-notice-session-v2')")
        c.nav(BASE + "/")
        ok_m = c.wait("!!document.querySelector('[role=\"dialog\"]') && document.body.innerText.includes('Dream👀 · 开发者')", 30)
        time.sleep(1.8)
        check("移动端公告自动弹出", ok_m)
        mobile_board = c.ev("!!document.querySelector('#dev-notice-board')")
        check("移动端弹窗内留言板可见", bool(mobile_board))
        c.shot("09_popup_mobile")
        # 推进到选择，确认移动端可完整操作
        for _ in range(10):
            if c.ev("document.body.innerText.includes('期待一下')"):
                break
            c.ev("""(()=>{const el=[...document.querySelectorAll('div')].find(d=>String(d.className).includes('cursor-pointer') && d.textContent.includes('Dream👀')); if(el){el.click(); return true;} return false;})()""")
            time.sleep(0.4)
        check("移动端公告可推进并出现选择", bool(c.ev("document.body.innerText.includes('期待一下')")))
        c.shot("09b_popup_mobile_choices")
        c.ev("(()=>{const b=document.querySelector('button[aria-label=\"关闭公告\"]'); if(b) b.click(); return true;})()")
        time.sleep(0.8)
        overflow = c.ev("document.documentElement.scrollWidth - document.documentElement.clientWidth")
        check("移动端首页无横向溢出", (overflow or 0) <= 1, f"{overflow}px")
        c.shot("10_home_mobile")
        c.nav(BASE + "/developer")
        time.sleep(2.5)
        overflow2 = c.ev("document.documentElement.scrollWidth - document.documentElement.clientWidth")
        check("移动端开发者页无横向溢出", (overflow2 or 0) <= 1, f"{overflow2}px")
        c.shot("11_developer_mobile")
        c.shot("12_developer_mobile_full", full=True)

        print("\nconsole errors:", c.errors[:3])
    finally:
        c.close()

    print("\n===== RESULT =====")
    passed = sum(1 for _, ok, _ in results if ok)
    for name, ok, _ in results:
        print(("PASS " if ok else "FAIL ") + name)
    print("TOTAL: %d/%d" % (passed, len(results)))


if __name__ == "__main__":
    main()
