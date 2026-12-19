"""Read-only deployment check with observed data from the public application."""
from playwright.sync_api import sync_playwright
import shutil

origin='https://smc.utalabs.tech'
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=shutil.which('google-chrome'),headless=True)
    for width in (320,360,412,1440):
        page=browser.new_page(viewport={'width':width,'height':850},locale='es-EC',is_mobile=width<600,has_touch=width<600)
        errors=[]
        page.on('pageerror',lambda err:errors.append(str(err)))
        page.on('request',lambda r:errors.append('broker') if '/broker' in r.url else None)
        with page.expect_response(origin+'/mesa/spot/datos',timeout=18000) as check:
            doc=page.goto(origin+'/mesa/spot?modo=dummy',wait_until='domcontentloaded')
            print('Page',doc.status,page.title())
            assert doc.status==200
        assert check.value.ok
        data=check.value.json()
        print('PUBLIC', {k:data.get(k) for k in ['status','reason','availability','checked','now','bbo']})
        print('SOURCES',list((data.get('macro') or {}).get('sources',{})))
        print('COUNTS',len(data['daily']),len(data['ticks']),data['stats']['n'])
        assert data['version']=='spot-h1-v1'
        assert data['stats']['hits']<=data['stats']['n']<=data['stats']['selected']
        assert len(data['daily'])>=2
        assert all(t['bid']<t['ask'] and t['stamp']<=data['now']+2 for t in data['ticks'])
        page.locator('#price small').wait_for(timeout=18000)
        assert page.locator('#notice').is_hidden()
        page.locator('#guide').click()
        page.locator('[data-answer=score]').click()
        assert '100' in page.locator('#reply').inner_text()
        for _ in range(4):page.locator('#advance').click()
        page.locator('#historical summary').click()
        assert '973' in page.locator('#study').inner_text() and '109' in page.locator('#study').inner_text()
        assert data.get('bbo') and data['bbo']['ask']>data['bbo']['bid']>0
        assert data.get('macro') and len(data['macro']['sources'])>=6
        assert '76 %' in page.locator('#goal').inner_text()
        assert page.locator('.market-switch a').count()==5
        page.locator('#comparativa summary').first.click()
        page.locator('[data-period=combined]').click()
        assert '11846' in page.locator('#compareCaption').inner_text()
        assert '53,61' in page.locator('#duel').inner_text()
        page.locator('[data-period=october]').click()
        assert '232' in page.locator('#compareCaption').inner_text()
        page.locator('[data-period=recent]').click()
        assert '59,38' in page.locator('#duel').inner_text()
        assert '26 horas' in page.locator('#overlap').inner_text()
        page.locator('#strategy').select_option('duo')
        assert '65,38' in page.locator('#duel').inner_text()
        page.locator('[data-period=archive]').click()
        assert '419' in page.locator('#duel').inner_text()
        assert 'menor al 5' in page.locator('#strength').inner_text()
        for option in ['trained','joint','consensus','breakout','trend','contrary','agreement','confirm']:
            page.locator('#strategy').select_option(option)
            assert page.locator('#duel section').count()==2
            assert page.evaluate('document.documentElement.scrollWidth-innerWidth')<=1,(width,option)
        page.locator('[data-period=live]').click()
        page.locator('#theme').click()
        page.locator('[data-range=week]').click()
        assert '5 cierres' in page.locator('#chartSource').inner_text()
        page.locator('#pro').click()
        assert page.locator('#technical').is_visible()
        assert page.evaluate('document.documentElement.scrollWidth-innerWidth')<=1
        assert not errors,errors
        print('LIVE',width,page.locator('#signal').inner_text(),page.locator('#source').inner_text())
        page.close()
    browser.close()
