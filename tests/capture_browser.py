"""Browser integration in a disposable PW_HOME."""
import tempfile,subprocess,sys,os,time,secrets,urllib.request,io
from playwright.sync_api import sync_playwright
from openpyxl import Workbook
from datetime import date
url='http://127.0.0.1:18768'
with tempfile.TemporaryDirectory() as folder,sync_playwright() as pw:
    browser=pw.chromium.launch(channel=os.getenv("PW_BROWSER","msedge"))
    p=browser.new_page()
    p.set_default_timeout(4000)
    errors=[]
    p.on('pageerror',lambda err:errors.append(str(err)))
    p.on('console',lambda m:errors.append(m.text) if m.type=='error' else None)
    p.on('dialog',lambda d:d.accept())
    server=subprocess.Popen([sys.executable,'-m','uvicorn','backend.main:app','--port','18768','--no-proxy-headers','--log-level','error'],env=dict(os.environ,PW_HOME=folder))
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
        p.keyboard.press('Alt+n')
        p.wait_for_selector('.capture:focus')
        p.fill('.capture','课间想法\n明天看完论文')
        submit()
        go('study')
        p.wait_for_selector('#paper h2')
        assert p.inner_text('#paper h2')=='课间想法'
        click('new study')
        p.screenshot(path='tests/quick.png')
        p.set_input_files('dialog input[type=file]','tests/quick.png')
        p.wait_for_selector('.thumbs img')
        click('preview')
        p.wait_for_selector('#preview .notePic')
        submit()
        p.wait_for_selector('#paper article img')
        assert p.locator('#paper article img').evaluate("img=>img.decode().then(()=>img.naturalWidth>0)")
        click('fav 2')
        p.wait_for_selector('.readtools .gold')
        click('writeNote 2')
        p.wait_for_selector('#inline-note')
        for kind in ['paste','drop']:
            p.locator('#inline-note').evaluate("""(el,kind)=>{
             let c=document.createElement('canvas');c.width=c.height=20
             let data=new DataTransfer(),bytes=Uint8Array.from(atob(c.toDataURL().split(',')[1]),x=>x.charCodeAt(0))
             data.items.add(new File([bytes],'clip.png',{type:'image/png'}))
             el.dispatchEvent(kind==='paste'?new ClipboardEvent(kind,{clipboardData:data}):new DragEvent(kind,{dataTransfer:data}))
            }""",kind)
            p.locator('.thumbs img').nth(1 if kind=='paste' else 2).wait_for()
        p.locator('#inlineForm .primary').click()
        p.locator('#paper article img').nth(2).wait_for()
        click('copy 2')
        p.locator('.thumbs img').nth(2).wait_for()
        submit()
        go('event')
        click('new event')
        p.fill('dialog [name=title]','测试日程')
        p.click('.suggestions button:text("运动")')
        p.locator('dialog [name=group] option:checked').filter(has_text='运动').wait_for(state='attached')
        assert p.input_value('dialog [name=group]')=='运动'
        p.fill('.typePicker input','摄影课')
        p.press('.typePicker input','Enter')
        p.wait_for_timeout(300)
        assert p.input_value('dialog [name=group]')=='摄影课'
        submit()
        go('settings')
        with p.expect_download() as dl:click('export json')
        data=json.loads(dl.value.path().read_text(encoding='utf8'))
        assert '摄影课' in data['settings']['event']
        assert sum(len((x.get('pictures') or {}).get('files',{})) for x in data['items'])==6
        assert r.post(url+'/api/restore',data=data,headers={'X-Workspace':'1'}).ok
        p.reload()
        p.wait_for_selector('.welcome')
        go('study')
        p.locator('#paper article img').nth(2).wait_for()
        assert not errors,errors
        print('CAPTURE PASS')
    finally:
        print('Browser errors:',errors)
        server.terminate();server.wait()
        browser.close()



