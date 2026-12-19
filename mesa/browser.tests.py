"""Offline browser test. Intercept every request, including deliberately unavailable daily data."""
from playwright.sync_api import sync_playwright
from pathlib import Path
from urllib.parse import urlparse
import mimetypes
import shutil

base = Path(__file__).resolve().parent
sample = dict(n=100,hits=54,up=46,upCalls=0,correctDown=54,correctUp=0,brier=.25,balanced=.5)
response = dict(created=1737000000,flat=0,fee=4,first=1730000000,last=1735000000,
    committee=dict(rows=100,n=100,hits=54,up=46,upHit=18,downHit=36,tripleHits=28,upPred=36,
        signals=20,correct=11,positive=8,trades=20,meanBP=-3.2),
    live=dict(logged=0,n=0,committee=dict(logged=0)),fit=1500,calibration=300,selected=0,
    test={k:sample for k in ['Dense','Conv','Session','Logit','Pool','Balanced','Blend']})
requests=[]
def local(r):
    path=urlparse(r.request.url).path
    requests.append(path)
    if path=='/mesa/neural':return r.fulfill(json=response)
    if path=='/mesa/daily':return r.fulfill(status=503,json={})
    p=base/({'/mesa/spot.js':'oro.js','/mesa/spot.css':'oro.css'}.get(path,Path(path).name))
    if p.is_file():return r.fulfill(path=p,content_type=mimetypes.guess_type(str(p))[0] or "text/plain")
    r.fulfill(status=404,body='')
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=shutil.which('google-chrome'),headless=True)
    for width,theme in [(360,'light'),(320,'dark'),(412,'dark'),(1365,'light')]:
        page=browser.new_page(viewport={'width':width,'height':900},locale='es-EC')
        page.set_default_timeout(5000)
        errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.route('**/*',local)
        page.add_init_script("localStorage.setItem('smc.style','"+theme+"')")
        page.goto('https://smc.test/mesa/simulador.html?s=XAUUSD&estudio=SPOT1H&periodo=forward',wait_until='networkidle')
        page.locator('#pairPeriod').wait_for(timeout=4000)
        assert '42 de 81' in page.locator('#pairPeriod').inner_text()
        assert 'Tres escenarios' in page.locator('#neural').inner_text()
        assert '55,00' in page.locator('#neural').inner_text()
        for key,content in [('core','372 de 690'),('extension','14 de 30'),('forward','42 de 81')]:
            page.locator(f'[data-period="{key}"]').click()
            assert content in page.locator('#pairPeriod').inner_text()
            page.locator('#pairPeriod details').evaluate_all('(items)=>items.forEach(n=>n.open=true)')
            assert 'periodo='+key in page.url
            overflow=page.evaluate("document.documentElement.scrollWidth-innerWidth")
            assert overflow<=1,(width,key,overflow)
        for option in ('SPOT4H','XAUUSD','SPOT1H'):
            page.locator(f'[data-choice="{option}"]').click()
        assert '42 de 81' in page.locator('#pairPeriod').inner_text()
        page.locator('summary').filter(has_text="una por una").click()
        page.wait_for_function('document.querySelector("#pairChoice").options.length===690',timeout=3000)
        page.locator('#pairNext').click()
        page.locator('#pairPrev').click()
        page.locator('#easyLaunch').click()
        page.locator('#egPrompts button').filter(has_text='Datos nuevos').click()
        assert '42 de 81' in page.locator('#egReply').inner_text()
        for i in range(3):page.locator('#egNext').click()
        page.locator('#egUp').click()
        assert '690' in page.locator('#egFeedback').inner_text()
        page.locator('#egClose').click()
        assert not errors,errors
        assert '/mesa/broker' not in requests
        print('OK',width,theme,'periods, tabs, ledger, specialist, Alicia, no overflow, no orders')
        page.close()
        page=browser.new_page(viewport={'width':width,'height':800},locale='es-EC')
        page.set_default_timeout(4000)
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.route('**/*',local)
        page.goto('https://smc.test/mesa/oro.html?modo=dummy',wait_until='networkidle')
        page.locator('#notice').wait_for()
        assert page.locator('#accuracy').inner_text()=='—'
        assert '76 %' in page.locator('#goal').inner_text()
        assert page.locator('.market-switch a').count()==5
        page.locator('#comparativa summary').first.click()
        page.locator('[data-period=recent]').click()
        assert 'no hay horas' in page.locator('#compareCaption').inner_text()
        assert page.locator('#duel section').count()==0
        assert not page.locator('#technical').is_visible()
        page.locator('#theme').click()
        assert page.locator('html').get_attribute('data-theme')=='light'
        page.locator('#guide').click()
        page.locator('[data-answer=score]').click()
        assert '100' in page.locator('#reply').inner_text()
        for i in range(4):
            assert f'Paso {i+1}' in page.locator('#stage').inner_text()
            page.locator('#advance').click()
        assert page.locator('#ledger').evaluate('e=>e.open')
        page.locator('#pro').click()
        assert page.locator('#technical').is_visible() and 'modo=pro' in page.url
        page.locator('#dummy').click()
        assert not page.locator('#technical').is_visible()
        assert page.evaluate('document.documentElement.scrollWidth-innerWidth')<=1
        assert '/mesa/broker' not in requests and not errors,errors
        print('OK spot landing, offline data guard, guided flow and modes',width)
        page.close()
    browser.close()
