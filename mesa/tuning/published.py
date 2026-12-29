"""Read-only smoke check for the public XAU comparison. No account requests."""
import shutil,json,sys,subprocess
from pathlib import Path
from playwright.sync_api import sync_playwright

def check_forecast(doc,width):
    v11=doc.locator('#v11')
    assert v11.is_visible() and '76 %' in v11.inner_text() and 'V11' in v11.inner_text()
    assert 'No se pudo leer' not in v11.inner_text()
    if width in (320,360,390,430,810,1280):
        groups=v11.locator(':scope > details')
        assert groups.count()==3
        for item in groups.all():
            item.locator(':scope > summary').click()
            assert doc.evaluate('document.body.scrollWidth<=innerWidth+1'),width
            assert item.evaluate('(el)=>Array.from(el.querySelectorAll(".el-row span")).every(s=>s.scrollWidth<=s.clientWidth+1)'),width
            item.locator(':scope > summary').click()
        print('Verified V11',width)
    v10=doc.locator('#v10')
    assert v10.is_visible() and '51,79 %' in v10.inner_text() and '+$12,19' in v10.inner_text()
    assert 'temporalmente no disponible' not in v10.inner_text()
    if width in (320,360,390,1280):
        groups=v10.locator(':scope > details')
        assert groups.count()==5
        for block in groups.all():
            block.locator(':scope > summary').click()
            assert doc.evaluate('document.body.scrollWidth<=innerWidth+1'),width
            assert block.evaluate('(el)=>Array.from(el.querySelectorAll(".ten-line span")).every(s=>s.scrollWidth<=s.clientWidth+1)'),width
            block.locator(':scope > summary').click()
        print('Verified V10',width)

ORIGIN='https://smc.utalabs.tech'
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=shutil.which('google-chrome'),headless=True)
    errors=[]
    doc=b.new_page(locale='es-EC')
    doc.on('pageerror',lambda err:errors.append(str(err)))
    doc.on('request',lambda r:errors.append('broker') if '/broker' in r.url else None)
    if '--preview' in sys.argv:
        pages=json.loads(subprocess.check_output(['node',str(Path(__file__).parent/'learn10/preview.mjs')]))
        for idx,content in enumerate(pages):
            doc.set_content(content)
            assert ['Sin precio reciente','Reuniendo historial','Pronóstico del'][idx] in doc.locator('#v10').inner_text()
            for width in (320,360,390,430,810,1280):
                doc.set_viewport_size({'width':width,'height':905})
                check_forecast(doc,width)
        assert not errors,errors
        print('Verified preview states',len(pages))
        b.close()
        sys.exit(0)
    status=doc.goto(ORIGIN+'/mesa/spot?modo=pro',wait_until='domcontentloaded',timeout=30000)
    assert status.ok
    assert doc.locator('a[href="/mesa/spot/tuning"]').count()==1
    for width in (320,360,390,430,810,1280):
        doc.set_viewport_size({'width':width,'height':905})
        assert doc.evaluate('document.body.scrollWidth<=innerWidth+1'),width
    response=doc.request.get(ORIGIN+'/mesa/spot/datos')
    assert response.ok
    original=response.json()
    assert original['version']=='spot-h1-v1'
    assert original['stats']['n']>=15 and original['stats']['hits']<=original['stats']['n']
    print('Primary',original['status'],original['stats']['hits'],original['stats']['n'])
    url=ORIGIN+'/mesa/spot/tuning'
    doc.locator('a[href="/mesa/spot/tuning"]').click()
    doc.wait_for_url(url,timeout=12000)
    for width in (320,360,390,430,810,1280):
        doc.set_viewport_size({'width':width,'height':905})
        assert doc.evaluate('document.body.scrollWidth<=innerWidth+1'),width
        assert doc.locator('article').count()==2 and doc.locator('tbody tr').count()==6
        assert '211 / 366' in doc.locator('tbody').inner_text()
        assert '102 / 184' in doc.locator('tbody').inner_text()
        for area in ('#controles','footer'):
            assert doc.locator(area+' a[href="/mesa/spot/tuning.json"]').is_visible()
        assert doc.locator('#sesiones').is_visible()
        assert 'Filtro por sesión' in doc.locator('#sesiones').inner_text()
        assert doc.locator('#compras').is_visible()
        assert 'Con filtro adicional' in doc.locator('#compras').inner_text()
        assert doc.locator('#controles').is_visible()
        assert 'Decisiones recientes' in doc.locator('#controles').inner_text()
        assert 'Con controles' in doc.locator('#controles').inner_text()
        assert doc.locator('#aprendizaje').is_visible()
        assert doc.locator('#aprendizaje .pill').count()==4
        assert 'Filtro adaptativo' in doc.locator('#aprendizaje').inner_text()
        check_forecast(doc,width)
        lv=doc.locator('#apalancamiento')
        assert lv.is_visible()
        v9=lv.locator('#v9')
        assert v9.is_visible() and '14 de 22' in v9.inner_text()
        if width in (320,1280):
            for item in v9.locator(':scope > details').all():
                item.locator(':scope > summary').click()
                assert doc.evaluate('document.body.scrollWidth<=innerWidth+1'),width
                for sub in item.locator('details').all():
                    sub.locator('summary').click()
                    assert doc.evaluate('document.body.scrollWidth<=innerWidth+1'),width
                    sub.locator('summary').click()
                item.locator(':scope > summary').click()
            assert v9.locator('.paired').count()==24
            assert v9.locator('.v9-rule').count()==14
            print('Verified V9',width)
        v8=lv.locator('#v8')
        assert v8.is_visible() and '12 de 22' in v8.inner_text()
        assert v8.locator('.v8-rule').count()==5
        if width in (320,1280):
            for item in v8.locator('details').all():
                item.locator('summary').click()
                assert doc.evaluate('document.body.scrollWidth<=innerWidth+1'),width
                item.locator('summary').click()
        mo=lv.locator("#mensual")
        assert mo.is_visible() and "10 / 22" in mo.inner_text()
        if width in (320,1280):
            for idx in (1,0):
                mo.locator("label").nth(idx).click()
                active=mo.locator(".mo-high" if idx else ".mo-normal")
                assert active.is_visible()
                for part in (".mo-old",".mo-rules"):
                    active.locator(part+" summary").click()
                    assert doc.evaluate("document.body.scrollWidth<=innerWidth+1"),width
                assert active.locator(".mo-line:visible").count()==26
                assert active.locator(".mo-rule:visible").count()==10
                active.locator(".mo-daily summary").click()
                assert active.locator(".mo-daily .mo-line:visible").count()==25
                assert doc.evaluate("document.body.scrollWidth<=innerWidth+1"),width
                active.locator(".mo-daily summary").click()
                for part in (".mo-old",".mo-rules"):
                    active.locator(part+" summary").click()
        assert 'US$ 100 virtuales · 2× por defecto' in lv.locator('#v7').inner_text()
        assert lv.locator('#v7 .lv-default').is_visible()
        assert lv.locator('.lv-scenario:visible').count()==1
        assert lv.locator('.lv-scenario:visible .lv-item').count()==9
        if width in (320,1280):
            for period in (1,0):
                lv.locator('label:has(input[name=period])').nth(period).click()
                for cost in (1,2,0):
                    lv.locator('label:has(input[name=cost])').nth(cost).click()
                    chosen=lv.locator(f'.lv-p{period} .lv-c{cost}')
                    assert chosen.is_visible()
                    assert 'Saldo a 2×' in chosen.locator('.lv-default').inner_text()
                    exp=chosen.locator('.lv-experiment')
                    exp.locator('summary').click()
                    assert 'Salidas por pérdida' in exp.inner_text()
                    exp.locator('summary').click()
                    last=chosen.locator('details').nth(6)
                    last.locator('summary').click()
                    assert last.locator('.lv-facts').is_visible()
                    assert 'Cierres forzosos' in last.inner_text()
                    assert doc.evaluate('document.body.scrollWidth<=innerWidth+1'),(width,period,cost)
                    last.locator('summary').click()
            print('Margin scenarios',width)
        print('Verified',width,doc.title(),doc.locator('article .big').all_text_contents())
    api=doc.request.get(url+'.json')
    assert api.ok
    result=api.json()
    assert [r['model'] for r in result['rows']]==['xau-risk-1','xau-shadow-1']
    for r in result['rows']:
        assert r['checked']==r['eligible']+r['gap']
        assert 0<=r['hits']<=r['n']<=r['selected']<=r['eligible']
        assert r['selected']==r['n']+r['pending']+r['missing']+r['tie']
        print('Prospective',r['model'],r['n'],r['checked'],r['selected'])
    c=result['comparison']
    assert c['model']=='xau-session-2'
    assert c['checked']==c['eligible']+c['unpaired']+c['gaps']
    for group,extra in [('original','removed'),('candidate','added')]:
        r=c[group]
        assert r['issued']==r['netN']+r['pending']+r['missing']
        assert r['netN']==r['n']+r['tie']
        assert r['hits']==c['common']['hits']+c[extra]['hits']
        print('Session',group,r['hits'],r['n'],r['issued'])
    buys=result['buys']
    assert buys['model']=='xau-buy-3'
    assert buys['before']['issued']==buys['after']['issued']+buys['skipped']['issued']
    for k in ['before','after','skipped']:
        r=buys[k]
        assert r['issued']==r['n']+r['pending']+r['missing']
        assert r['wins']<=r['n'] and r['drawdownBP']>=0
        print('Purchases',k,r['n'],r['meanBP'])
    control=result['controls']
    assert control['model']=='xau-guard-4'
    assert control['baseline']['issued']==control['guarded']['issued']+control['blocked']['issued']
    assert len(control['ledger'])==control['baseline']['issued']+control['screened']['issued']
    assert control['baseline']['issued']+control['unpaired']==buys['after']['issued']
    print('Guard',control['current'],control['guarded']['n'])
    v=result['learning']
    assert v['model']=='xau-adapt-5'
    assert v['baseline']['issued']==v['adaptive']['issued']+v['missed']['issued']
    assert v['baseline']['issued']+v['unpaired']==buys['after']['issued']
    assert all(b['action']=='warmup' for b in v['bands'] if b['n']<8)
    print('Learning',v['baseline']['n'],v['adaptive']['n'],v['warmup'],v['weekly'] is not None)
    study=result['experiment']
    assert study['mode']=='paper' and study['version']=='xau-11'
    assert study['checked']==study['closed']+study['pending']+study['missing']
    assert study['reference']['n']<=120 and study['closed']==study['scores']['control']['up']['n']
    assert not any(k in str(study) for k in ['"layer"',"'layer'","'body'","'bids'","'payload'"])
    if study['model']:
        model=study['model']
        assert model['n']==0 or model['last']+2190<model['day']
    print('V11 served',study['reference'],study['model'],study['closed'])
    prob=result['probability']
    assert prob['mode']=='paper' and prob['version']=='xau-prob-10'
    assert prob['checked']==sum(prob[k] for k in ['closed','gap','missing','pending'])
    assert 0<=prob['live']['points']<=49
    for key in ['up','win']:
        for values in prob['scores'][key].values():
            assert values['n']==prob['closed'] and 0<=values['hits']<=prob['closed']
            if values['n']:
                assert 0<=values['brier']<=1
    paper10=prob['purchases']
    assert paper10['selected']==paper10['closed']+paper10['missing']+paper10['pending']
    if paper10['accounts']:
        assert paper10['accounts']['v9']['trades']==paper10['closed']
        assert not paper10['missing']
    assert 'payload' not in str(prob) and 'bids' not in str(prob)
    print('V10 live',prob['checked'],prob['closed'],prob['live']['points'])
    lv=result['leverage']
    assert lv['version']=='xau-leverage-6'
    assert lv['selected']==lv['pending']+lv['complete']+lv['missing']
    assert len(lv['scenarios'])==(9 if lv['complete'] and not lv['missing'] else 0)
    print('Leverage',lv['selected'],lv['complete'],lv['missing'])
    entry=lv['entry']
    assert entry['version']=='xau-entry-9' and entry['mode']=='paper'
    assert entry['state'] in ('scheduled','pending','waiting','tracking','missing','halted')
    if entry['accounts']:
        acct=entry['accounts']
        assert acct['base']['trades']==acct['delay']['trades']==entry['closed']
        assert acct['flat5']['trades']+entry['omitted']['total']==entry['closed']
        assert 'bids' not in str(entry)
    print('Entry V9',entry['state'],entry['closed'],len(entry['pending']))
    feedback=lv['feedback']
    assert feedback['mode']=='paper' and feedback['version']=='xau-feedback-8'
    assert feedback['state'] in ('scheduled','waiting','tracking','missing','halted')
    if feedback['accounts']:
        assert set(feedback['accounts'])=={'base','learn','loss'}
    print('V8',feedback['state'])
    paper=lv['paper']
    assert (paper['version'],paper['mode'],paper['initial'],paper['x'])==('xau-paper-7','paper',100,2)
    if lv['missing']:
        assert paper['account'] is None and not paper['plans']
    else:
        assert paper['account']['policy']=='2'
        assert paper['account']['trades']+paper['account']['denied']==lv['complete']
        assert all(q['x']==2 for q in paper['plans'])
    if not lv['missing'] and not paper['account']['forced']:
        assert abs(sum(r['net'] for r in paper['monthly'])-paper['account']['profit'])<1e-6
        assert paper['daily']['account']['trades']<=paper['account']['trades']
    print('Monthly data',len(paper['monthly']))
    print('V7',paper['status'],paper['x'],paper['initial'])
    assert not errors,errors
    b.close()
