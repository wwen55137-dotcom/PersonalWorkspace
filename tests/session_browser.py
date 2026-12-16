"""Run from project root using Playwright and Edge."""
import os, subprocess, sys, tempfile, time, urllib.request, secrets
from playwright.sync_api import sync_playwright

url = "http://127.0.0.1:18770"
with tempfile.TemporaryDirectory() as folder, sync_playwright() as pw:
    for step in range(3):
        server = subprocess.Popen([sys.executable, "-m", "uvicorn", "backend.main:app",
            "--port", "18770", "--no-proxy-headers", "--log-level", "error"],
            env=dict(os.environ, PW_HOME=folder))
        try:
            for _ in range(100):
                assert server.poll() is None
                try:
                    urllib.request.urlopen(url + "/ready").close()
                    break
                except OSError:
                    time.sleep(.1)
            browser = pw.chromium.launch_persistent_context(folder + "/profile", channel="msedge")
            try:
                page = browser.new_page()
                page.goto(url)
                def post(path, data):
                    return page.evaluate("""async ([path,data]) => (await fetch(path,{
                        method:'POST',headers:{'Content-Type':'application/json','X-Workspace':'1'},
                        body:JSON.stringify(data)})).status""", [path,data])
                if step == 0:
                    assert post("/auth/setup", dict(name="test",password=secrets.token_hex(16))) == 200
                    assert any(c["name"]=="pw" and c["httpOnly"] and c["expires"]>time.time()+360*86400 for c in browser.cookies())
                if step == 1:
                    assert page.evaluate("fetch('/api/state').then(r=>r.status)") == 200
                    assert post("/api/logout", {}) == 200
                if step:
                    assert page.evaluate("fetch('/api/state').then(r=>r.status)") == 401
                    assert not any(c["name"]=="pw" for c in browser.cookies())
            finally:
                browser.close()
        finally:
            server.terminate()
            server.wait()
        print("PASS", step)
