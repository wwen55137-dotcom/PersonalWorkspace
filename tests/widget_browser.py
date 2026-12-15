"""Run before launching desktop. PW_HOME isolates all test records."""
import os, tempfile, subprocess, sys, secrets
from datetime import date
from playwright.sync_api import sync_playwright, expect

base='http://127.0.0.1:18761'
with tempfile.TemporaryDirectory() as folder, sync_playwright() as pw:
    proc=subprocess.Popen([sys.executable,'-m','backend.desktop'],stdin=subprocess.PIPE,stdout=subprocess.PIPE,env=dict(os.environ,PW_HOME=folder))
    try:
        assert proc.stdout.readline().strip()==b'READY'
        browser=pw.chromium.launch(channel='msedge')
        ctx=browser.new_context(viewport={'width':340,'height':560})
        widget=ctx.new_page()
        errors=[]
        widget.on('pageerror',lambda e:errors.append(str(e)))
        widget.on('console',lambda m:errors.append(m.text) if m.type=='error' else None)
        r=ctx.request
        def post(path,data):
            res=r.post(base+path,data=data,headers={'X-Workspace':'1'})
            assert res.ok,res.text()
            return res.json()
        assert r.get(base+'/desktop/state').status==401
        widget.goto(base+'/widget.html')
        expect(widget.locator('.locked')).to_be_visible()
        post('/auth/setup',dict(name='Test',password=secrets.token_hex(14)))
        d=date.today().isoformat()
        key=post('/api/save/0',dict(kind='task',title='阅读笔记',day=d,notes='保留',steps=[dict(text='步骤',done=True)]))
        post('/api/save/0',dict(kind='event',title='例会',day=d,start=d+'T08:30',end=d+'T09:30',repeat='每周'))
        widget.reload()
        expect(widget.locator('.task')).to_have_text('阅读笔记')
        expect(widget.locator('.event')).to_contain_text('例会')
        widget.screenshot(path='tests/widget.png')
        widget.locator('[data-act^="check "]').click()
        expect(widget.locator('.checked')).to_be_visible()
        row=next(x for x in r.get(base+'/api/state').json()['items'] if x['kind']=='task')
        assert row['status']=='已完成' and row['notes']=='保留' and row['steps'][0]['done']
        widget.locator('[data-act=scope]').click()
        assert not widget.locator('.task').count()
        widget.locator('[data-act=next]').click()
        widget.locator('[data-act=today]').click()
        expect(widget.locator('.checked')).to_be_visible()
        widget.locator('.checked').click()
        expect(widget.locator('.checked')).to_have_count(0)
        assert widget.evaluate('document.body.scrollWidth')<=340
        post('/api/logout',{})
        widget.reload()
        expect(widget.locator('.locked')).to_be_visible()
        assert not errors, errors
        print('WIDGET PASS')
        browser.close()
    finally:
        proc.stdin.close()
        proc.wait(10)
        print('Server exit',proc.returncode)
