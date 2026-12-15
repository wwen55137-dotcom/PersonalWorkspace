"""Run from project root with Playwright and Edge installed."""
import tempfile,subprocess,sys,os,time,secrets,urllib.request
from playwright.sync_api import sync_playwright

url='http://127.0.0.1:18765'
def start(folder):
    proc=subprocess.Popen([sys.executable,'-m','uvicorn','backend.main:app','--port','18765','--no-proxy-headers','--log-level','error'],env=dict(os.environ,PW_HOME=folder))
    for _ in range(100):
        if proc.poll() is not None: raise RuntimeError("server exited")
        try:
            urllib.request.urlopen(url+'/ready')
            return proc
        except OSError: time.sleep(.1)
    proc.terminate()
    raise TimeoutError()

with tempfile.TemporaryDirectory() as folder,sync_playwright() as pw:
    browser=pw.chromium.launch(channel=os.getenv("PW_BROWSER","msedge"))
    p=browser.new_page()
    p.set_default_timeout(3000)
    errors=[]
    p.on('pageerror',lambda err:errors.append(str(err)))
    p.on('console',lambda m:errors.append(m.text) if m.type=='error' else None)
    p.on('dialog',lambda d:d.accept())
    server=start(folder)
    try:
        r=p.request
        assert r.get(url+'/api/state').status==401
        assert r.post(url+'/auth/setup',data={}).status==403
        p.goto(url)
        def fill(k,v):p.locator('[name="'+k+'"]:visible').last.fill(v)
        def click(a):p.locator('[data-act="'+a+'"]:visible').first.click()
        def state():return r.get(url+'/api/state').json()
        def submit():
            p.locator('footer button.primary').click()
            p.locator('dialog').wait_for(state='hidden')
        password=secrets.token_hex(12)
        fill('name','测试')
        fill('password',password)
        p.locator('#login button').click()
        p.wait_for_selector('nav',state='attached')
        for k in ['study','work','task','event']:
            click('new '+k)
            if k=='study':
                p.locator('dialog summary').click()
                p.select_option('dialog [name=group]','Python')
            fill('title',k+' 测试')
            if k in ['study','work']:
                fill('minutes','90')
                fill('body','<img src=x onerror=alert(1)> **test** $x^2$')
                click('preview')
                assert not p.locator('#preview img').count()
                assert p.locator('.katex').count()
            if k=='task':fill('steps','A\nB')
            if k=='event':p.select_option('[name=repeat]','每天')
            submit()
        assert len(state()['items'])==4
        for i,k in enumerate(['study','work','task','event','stats','settings']):
            click('go '+k)
            p.wait_for_selector(['#filter','#filter','#filter','.calendar','.heat','#prefs'][i])
            if k=='study':
                fill('q','missing')
                assert not p.locator('.entry').count()
                fill('q','测试')
                p.select_option('#filter [name=group]','Python')
                assert p.locator('.entry').count()==1
                click('edit 1')
                fill('title','changed')
                submit()
            if k=='task':
                p.locator('[data-step]').first.check()
                p.wait_for_timeout(250)
                click('done 3')
                p.wait_for_timeout(250)
                click('mode 看板视图')
                assert p.locator('.board').count()
            if k=='event':
                for mode in ['周','日','列表','月']:click('period '+mode)
                assert p.locator('.event').count()>1
            if k=='stats':
                for mode in ['年','月','日','周']:click('period '+mode)
                assert '1 小时 30' in p.inner_text('main')
        p.screenshot(path='tests/settings.png')
        p.locator('#prefs [name=dark]').check()
        p.locator('#prefs button').click()
        p.wait_for_selector('body.dark')
        click('export json')
        click('backup')
        p.wait_for_selector('[data-act^="recover"]')
        saved=state()
        assert any(x['title']=='changed' for x in saved['items'])
        assert any(x['steps'] and x['steps'][0]['done'] and x['status']=='已完成' for x in saved['items'])
        click('go work')
        click('del 2')
        p.wait_for_selector('.empty')
        assert len(state()['items'])==3
        click('go settings')
        click('recover '+saved['backups'][0])
        p.wait_for_timeout(400)
        assert len(state()['items'])==4 and len(state()['backups'])==2
        p.set_viewport_size({'width':390,'height':844})
        assert p.evaluate('document.body.scrollWidth')<=390
        server.terminate();server.wait()
        server=start(folder)
        assert len(state()['items'])==4
        data=state()
        headers={'X-Workspace':'1'}
        def send(path,body):return r.post(url+'/api/'+path,data=body,headers=headers)
        assert send('restore',{'settings':data['settings'],'items':[{}]}).status==422
        assert send('restore',{'settings':data['settings'],'items':[{k:v for k,v in x.items() if k!='id'} for x in data['items']]}).ok
        assert len(state()['backups'])==3 and len(state()['items'])==4
        assert send('password',{'old':'wrong','password':password}).status==403
        new=secrets.token_hex(14)
        assert send('password',{'old':password,'password':new}).ok
        password=new
        click('toggle')
        click('logout')
        p.wait_for_selector('#login')
        assert r.get(url+'/api/state').status==401
        fill('password',password)
        p.locator('#login button').click()
        p.wait_for_selector('nav',state='attached')
        assert not errors,errors
        p.screenshot(path='tests/mobile.png')
        p.set_viewport_size({'width':1280,'height':850})
        p.screenshot(path='tests/home.png')
        print('PASS')
    finally:
        print('Browser errors:',errors)
        server.terminate();server.wait()
        browser.close()



