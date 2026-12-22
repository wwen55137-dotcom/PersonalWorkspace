"""Run from root with Edge and Playwright."""
import tempfile, socket, sys, os, time, secrets, threading
from pathlib import Path
import uvicorn
from playwright.sync_api import sync_playwright

sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
with tempfile.TemporaryDirectory() as folder, socket.socket() as sock,sync_playwright() as pw:
    os.environ['PW_HOME']=folder
    from backend.database import db
    assert db.resolve()==Path(folder).resolve()/'data/workspace.sqlite'
    from backend.desktop import app
    sock.bind(('127.0.0.1',0))
    url='http://127.0.0.1:'+str(sock.getsockname()[1])
    server=uvicorn.Server(uvicorn.Config(app,log_level='error'))
    worker=threading.Thread(target=server.run,kwargs={'sockets':[sock]},daemon=True)
    worker.start()
    try:
        browser=pw.chromium.launch(channel='msedge')
        p=browser.new_page(viewport=dict(width=1440,height=980),has_touch=True)
        p.set_default_timeout(4000)
        errors=[]
        p.on('pageerror',lambda e:errors.append(str(e)))
        r=p.request
        assert server.started and r.get(url+'/ready').json() is False
        def post(path,data):
            res=r.post(url+path,data=data,headers={'x-workspace':'1'})
            assert res.ok,res.text()
            return res.json()
        post('/auth/setup',dict(name='test',password=secrets.token_hex(12)))
        p.goto(url)
        p.wait_for_selector('[data-act="go event"]')
        a,b,dest=p.evaluate("()=>[today(),add(today(),1),add(today(),today().slice(8)>15?-2:2)]")
        event=post('/api/save/0',dict(kind='event',title='event',day=a,start=a+'T15:00',end=b+'T10:30',remind=a+'T14:00',notes='keep'))
        task=post('/api/save/0',dict(kind='task',title='task',day=a,end=a+'T19:30',status='进行中'))
        p.locator('[data-act="go event"]').first.click()
        def move(i,day,dst,touch=False):
            src=p.locator(f'[data-move="{i}"][data-from="{day}"]').first
            target=p.locator('[data-drop="'+dst+'"]').first
            src.scroll_into_view_if_needed()
            def xy(el):
                box=el.bounding_box()
                return dict(x=box['x']+box['width']/2,y=box['y']+box['height']/2)
            x,y=xy(src),xy(target)
            with p.expect_response(lambda res:'/api/move/' in res.url) as res:
                if touch:
                    client=p.context.new_cdp_session(p)
                    for kind,pts in [('touchStart',[x]),('touchMove',[y]),('touchEnd',[])]:
                        client.send('Input.dispatchTouchEvent',dict(type=kind,touchPoints=pts))
                else:
                    p.mouse.move(**x);p.mouse.down();p.mouse.move(**y,steps=10);p.mouse.up()
            assert res.value.ok,res.value.text()
            src.wait_for(state='detached')
            print('Moved',i,dst)
        def state(i):
            return next(x for x in r.get(url+'/api/state').json()['items'] if x['id']==i)
        twelfth=a[:8]+'12'
        fourteenth=a[:8]+'14'
        plain=post('/api/save/0',dict(kind='task',title='读论文',day=twelfth))
        p.reload()
        p.locator('[data-act="go event"]').first.click()
        move(plain,twelfth,fourteenth)
        assert state(plain)['day']==fourteenth and not state(plain)['start']
        p.locator(f'[data-move="{plain}"][data-from="{fourteenth}"]').first.wait_for()
        move(event,a,dest)
        row=state(event)
        assert row['notes']=='keep' and row['remind']==dest+'T14:00' and row['end']==p.evaluate('d=>add(d,1)',dest)+'T10:30'
        p.set_viewport_size(dict(width=390,height=844))
        move(task,a,dest,True)
        assert state(task)['end']==dest+'T19:30'
        p.goto(url+'/widget.html')
        p.locator('[data-drop="'+dest+'"]').click()
        move(task,dest,a)
        assert state(task)['end']==a+'T19:30' and state(task)['status']=='进行中'
        assert not errors,errors
        print('PASS mouse, touch, widget, persistence')
        browser.close()
    finally:
        server.should_exit=True
        worker.join(5)
