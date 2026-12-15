"""Browser integration in a disposable PW_HOME."""
import tempfile,subprocess,sys,os,time,secrets,urllib.request,io
from playwright.sync_api import sync_playwright
from openpyxl import Workbook
from datetime import date
url='http://127.0.0.1:18767'
with tempfile.TemporaryDirectory() as folder,sync_playwright() as pw:
    browser=pw.chromium.launch(channel=os.getenv("PW_BROWSER","msedge"))
    p=browser.new_page()
    p.set_default_timeout(4000)
    errors=[]
    p.on('pageerror',lambda err:errors.append(str(err)))
    p.on('console',lambda m:errors.append(m.text) if m.type=='error' else None)
    p.on('dialog',lambda d:d.accept())
    server=subprocess.Popen([sys.executable,'-m','uvicorn','backend.main:app','--port','18767','--no-proxy-headers','--log-level','error'],env=dict(os.environ,PW_HOME=folder))
    try:
        for _ in range(100):
            if server.poll() is not None:raise RuntimeError()
            try:urllib.request.urlopen(url+'/ready');break
            except OSError:time.sleep(.1)
        r=p.request
        api=url+'/api/finance'
        assert r.get(api).status==401
        assert r.post(api+'/batch',data=[],headers={'X-Workspace':'1'}).status==401
        assert r.post(url+'/auth/setup',data=dict(name='测试',password=secrets.token_hex(10)),headers={'X-Workspace':'1'}).ok
        p.goto(url)
        def click(a):p.locator('[data-act="'+a+'"]:visible').first.click()
        def go(name):
            if p.viewport_size['width']<=800:click('toggle')
            click('go '+name)
            p.wait_for_selector('body[data-page="'+name+'"]')
        p.wait_for_selector('.welcome')
        p.keyboard.press('n')
        p.wait_for_selector('dialog[open]')
        p.fill('dialog [name=title]','周报整理')
        p.keyboard.press('Control+Enter')
        p.wait_for_selector('dialog',state='hidden')
        p.wait_for_selector('.entry')
        p.locator('.entry [data-act^="done "]').first.click()
        p.wait_for_selector('.entry',state='hidden')
        p.locator('[data-act^="pickDay"]').first.click()
        p.wait_for_selector('body[data-page=event]')
        go('settings')
        for n in (1,2,3,4,0):
            p.locator('.skin input').nth(n).check()
            p.locator('#appearance button').click()
            p.wait_for_selector('body[data-skin="'+str(n)+'"]')
        p.locator('[name=still]').check()
        p.locator('[name=week]').uncheck()
        p.select_option('[name=density]','紧凑')
        p.fill('[name=radius]','14')
        p.locator('#appearance button').click()
        p.wait_for_selector('body.still.compact')
        p.reload()
        p.wait_for_selector('body.still.compact .welcome')
        assert not p.locator('.weekly').count()
        go('settings')
        p.locator('[name=still]').uncheck()
        p.locator('[name=week]').check()
        p.select_option('[name=density]','舒适')
        p.fill('[name=radius]','18')
        p.locator('#appearance button').click()
        p.wait_for_selector('body:not(.compact)')
        p.locator('[name=mode][value=system]').check()
        p.locator('#appearance button').click()
        p.emulate_media(color_scheme='dark')
        p.wait_for_selector('body.dark')
        p.reload()
        p.wait_for_selector('body.dark .welcome')
        p.emulate_media(color_scheme='light')
        p.wait_for_selector('body:not(.dark)')
        go('study')
        click('new study')
        p.locator('dialog summary').click()
        p.fill('dialog [name=title]','图算法笔记')
        p.fill('dialog [name=body]','## 广度优先遍历')
        p.fill('dialog [name=minutes]','45')
        p.locator('dialog .primary').click()
        p.wait_for_selector('#paper article h2')
        p.locator('[data-act^="writeNote"]').click()
        p.fill('#inline-note','## 广度优先遍历\n使用队列依次访问每一层节点。')
        p.keyboard.press('Control+Enter')
        p.wait_for_selector('#paper article p')
        click('focusNote')
        p.wait_for_selector('body.reading')
        p.keyboard.press('Escape')
        p.wait_for_selector('body:not(.reading)')
        go('work')
        click('new work')
        p.fill('dialog [name=title]','整理实验结果')
        p.fill('dialog [name=body]','整理本轮实验数据，核对对照组。')
        p.fill('dialog [name=minutes]','60')
        p.locator('dialog .primary').click()
        p.wait_for_selector('.journal .excerpt')
        overflow=[]
        for w in (1280,834,390):
            p.set_viewport_size({'width':w,'height':880})
            for name in 'home study work task event finance stats settings'.split():
                go(name)
                p.locator('.wrap').evaluate("e=>Promise.all(e.getAnimations().map(a=>a.finished))")
                if name=="event" and w<=834:assert p.locator(".scroll").evaluate("el=>el.scrollWidth<=el.clientWidth")
                if p.evaluate('document.body.scrollWidth')>w:overflow.append((w,name))
                p.screenshot(path='tests/ui-'+str(w)+'-'+name+'.png')
        print('overflow',overflow)
        assert not errors and not overflow
        print('UI PASS')
    finally:
        print('Browser errors:',errors)
        server.terminate();server.wait()
        browser.close()


