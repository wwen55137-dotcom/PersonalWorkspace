"""Browser integration in a disposable PW_HOME."""
import tempfile,subprocess,sys,os,time,secrets,urllib.request,io
from playwright.sync_api import sync_playwright
from openpyxl import Workbook
from datetime import date
url='http://127.0.0.1:18769'
with tempfile.TemporaryDirectory() as folder,sync_playwright() as pw:
    browser=pw.chromium.launch(channel=os.getenv("PW_BROWSER","msedge"))
    p=browser.new_page()
    p.set_default_timeout(4000)
    errors=[]
    p.on('pageerror',lambda err:errors.append(str(err)))
    p.on('console',lambda m:errors.append(m.text) if m.type=='error' else None)
    p.on('dialog',lambda d:d.accept())
    server=subprocess.Popen([sys.executable,'-m','uvicorn','backend.main:app','--port','18769','--no-proxy-headers','--log-level','error'],env=dict(os.environ,PW_HOME=folder))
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
        import json
        def submit():
            p.keyboard.press('Control+Enter')
            p.wait_for_selector('dialog',state='hidden')
            p.wait_for_timeout(220)
        click('diaryNew')
        p.locator('.moodChoices button').first.click()
        p.fill('[name=moment]','08:10')
        submit()
        assert '开心' not in p.inner_text('main')
        go('diary')
        p.keyboard.press('Alt+j')
        p.fill('.capture','散步时看到了晚霞')
        p.fill('[name=mood]','放松')
        p.fill('[name=moment]','18:10')
        p.set_input_files('dialog input[type=file]',dict(name='demo.png',mimeType='image/png',buffer=p.screenshot()))
        p.wait_for_selector('.thumbs img')
        submit()
        assert p.locator('time').all_text_contents()==['18:10','08:10']
        p.wait_for_selector('.story img')
        click('diaryEdit 2')
        p.fill('[name=mood]','很满足')
        submit()
        p.reload()
        p.wait_for_selector('.welcome')
        go('diary')
        p.wait_for_selector('.story img')
        assert '很满足' in p.inner_text('.diary')
        click('diaryNew')
        p.fill('dialog [name=day]','2020-04-01')
        p.fill('.capture','补记')
        submit()
        assert p.locator('time').count()==1
        click('diaryAll')
        assert p.locator('time').count()==3
        p.set_viewport_size({'width':390,'height':844})
        assert p.evaluate('document.body.scrollWidth')<=390
        go('settings')
        with p.expect_download() as dl:click('export json')
        data=json.loads(dl.value.path().read_text(encoding='utf8'))
        assert len(data['items'])==3 and any(x.get('pictures',{}).get('files') for x in data['items'])
        assert r.post(url+'/api/restore',data=data,headers={'X-Workspace':'1'}).ok
        go('diary')
        p.wait_for_selector('.story img')
        p.locator('[data-act^="diaryDelete"]').first.click()
        p.wait_for_selector('.story img',state='detached')
        assert not errors,errors
        print('DIARY PASS')
    finally:
        print('Browser errors:',errors)
        server.terminate();server.wait()
        browser.close()



