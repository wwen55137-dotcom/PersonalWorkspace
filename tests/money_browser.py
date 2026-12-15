"""Browser integration in a disposable PW_HOME."""
import tempfile,subprocess,sys,os,time,secrets,urllib.request,io
from playwright.sync_api import sync_playwright
from openpyxl import Workbook
from datetime import date
url='http://127.0.0.1:18766'
with tempfile.TemporaryDirectory() as folder,sync_playwright() as pw:
    browser=pw.chromium.launch(channel=os.getenv("PW_BROWSER","msedge"))
    p=browser.new_page()
    p.set_default_timeout(4000)
    errors=[]
    p.on('pageerror',lambda err:errors.append(str(err)))
    p.on('console',lambda m:errors.append(m.text) if m.type=='error' else None)
    p.on('dialog',lambda d:d.accept())
    server=subprocess.Popen([sys.executable,'-m','uvicorn','backend.main:app','--port','18766','--no-proxy-headers','--log-level','error'],env=dict(os.environ,PW_HOME=folder))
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
        def fill(k,v):p.locator('#edit [name="'+k+'"]').fill(v)
        def save():
            with p.expect_response(lambda res:res.url==api) as result:p.locator('footer .primary').click()
            p.wait_for_selector('dialog',state='hidden')
            p.wait_for_timeout(150)
            return result.value.json()
        click('go finance')
        click('finTab 账户')
        click('finNew account')
        fill('name','现金')
        fill('amount','1000.00')
        save()
        click('finNew bill')
        fill('amount','12.34')
        fill('partner','面馆')
        data=save()
        assert list(data['balances'].values())==[98766]
        click('finTab 预算')
        click('finNew budget')
        fill('amount','15')
        data=save()
        assert list(data['used'].values())==[1234]
        click('finTab 总览')
        assert '80%' in p.inner_text('.cash')
        assert '¥12.34' in p.inner_text('.cash')
        for mode in '日周年月':click('finPeriod '+mode)
        p.screenshot(path='tests/finance.png')
        click('finTab 账单')
        day=date.today().isoformat()
        rows=[['微信支付账单'],['交易时间','收/支','金额(元)','交易对方','交易单号'],[day+' 00:00:00','支出','0.01','便利店','001'],['无法识别']]
        csv='\n'.join(','.join(r) for r in rows).encode('utf-8-sig')
        def preview(filename,raw):
            click('finImport')
            p.set_input_files('#billFile',dict(name=filename,mimeType='application/octet-stream',buffer=raw))
            p.select_option('[name=fallback]',index=1)
            p.click('#review')
        preview('wx.csv',csv)
        assert p.locator('[data-row]:checked').count()==1
        assert '时间无法识别' in p.inner_text('#rows')
        p.click('#commitBills')
        p.wait_for_selector('dialog',state='hidden')
        assert list(r.get(api).json()['balances'].values())==[98765]
        preview('wx.csv',csv)
        assert '疑似重复' in p.inner_text('#rows')
        click('close')
        wb=Workbook()
        for row in rows:wb.active.append(row)
        b=io.BytesIO();wb.save(b)
        preview('wx.xlsx',b.getvalue())
        assert '疑似重复' in p.inner_text('#rows')
        click('close')
        ali=('支付宝交易明细\n交易时间,交易分类,交易对方,收/支,金额,交易状态,交易订单号\n'+day+' 00:00:00,工资收入,公司,收入,100,交易成功,AL100\n'+day+' 23:00:00,退款,面馆,收入,1,退款成功,AL101').encode('gb18030')
        preview('ali.csv',ali)
        assert '请关联退款原单' in p.inner_text('#rows')
        assert p.locator('[data-row]:checked').count()==1
        p.click('#commitBills')
        p.wait_for_selector('dialog',state='hidden')
        assert list(r.get(api).json()['balances'].values())==[108765]
        for fmt in ['CSV','Excel','JSON']:
            with p.expect_download() as file:click('finExport '+fmt)
            assert file.value.path().stat().st_size>0
        click('finTab 总览')
        click('finTab 储蓄目标')
        click('finNew goal')
        fill('name','旅行')
        fill('amount','1000')
        fill('until',day)
        data=save()
        goal=next(x for x in data['entries'] if x['kind']=='goal')
        click('finSaving '+goal['id'])
        fill('amount','120')
        data=save()
        assert list(data['balances'].values())==[108765]
        assert '12.0%' in p.inner_text('.cash')
        click('finNew bill')
        fill('partner','订阅续费')
        fill('amount','8.00')
        p.locator('#edit [name=calendar]').check()
        p.select_option('#edit [name=repeat]','每月')
        p.set_input_files('#receipt','tests/finance.png')
        data=save()
        bill=next(x for x in data['entries'] if x['partner']=='订阅续费')
        assert bill['attached']
        click('go event')
        p.wait_for_selector('.calendar')
        p.locator('.calendar .event').filter(has_text='订阅续费').first.click()
        p.wait_for_selector(".proof[src]"); assert p.locator(".proof").evaluate("img=>img.decode().then(()=>img.naturalWidth>0)")
        fill('amount','7.01')
        data=save()
        assert list(data['balances'].values())==[108064]
        click('go finance')
        click('finTab 账单')
        click('finDelete '+bill['id'])
        p.wait_for_selector('[data-act="finDelete '+bill['id']+'"]',state='detached')
        assert list(r.get(api).json()['balances'].values())==[108765]
        click('finTab 总览')
        click('finHide')
        p.wait_for_selector('text=••••')
        assert '¥' not in p.inner_text('.cash')
        p.set_viewport_size({'width':390,'height':844})
        assert p.evaluate('document.body.scrollWidth')<=390
        assert not errors,errors
        print('FINANCE PASS')
    finally:
        print('Browser errors:',errors)
        server.terminate();server.wait()
        browser.close()

