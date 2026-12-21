"""Only public GETs on the published application. No account interaction."""
import csv, io, time
from datetime import datetime
from decimal import Decimal
from playwright.sync_api import sync_playwright
import shutil
p=sync_playwright().start()
browser=p.chromium.launch(executable_path=shutil.which('google-chrome'),headless=True)
page=browser.new_page(locale='es-EC')
assert page.goto('https://smc.utalabs.tech/mesa/spot',wait_until='domcontentloaded').ok
URL='https://smc.utalabs.tech/mesa/spot/pulso?par='
pairs=['BTCUSDT','ETHUSDT','SOLUSDT','XRPUSDT','BNBUSDT','PAXGUSDT']
failed=[]
for pair in pairs:
    state=page.evaluate("""async url=>{
      const r=await fetch(url,{cache:'no-store'})
      if(!r.ok)throw Error('Página no disponible '+r.status)
      return r.json()
    }""",URL+pair)
    assert state['historyPair']==pair and state['pair']==pair[:-1] and abs(state['now']-time.time())<90
    assert len(state['legacy'])==5
    s=state['selected']
    f=state.get('futures')
    print('FUTURE',pair,f,state.get('futuresError'),flush=True)
    if f:
        assert f['mark']>0 and f['index']>0 and f['openInterest']>=0 and -2<=state['now']-f['stamp']<=190
        assert (f['venue'],f['currency']) in [('Hyperliquid','USDT'),('Kraken','USD')]
    assert 'flowTest' in state['live']
    assert state['protocol']==state['live']['protocol']==2
    assert set(state['experiments']['temporal'])=={'total','weekend','december'}
    for item in state['live']['recent']:
        if item['outcome'] not in ('hit','miss','flat'):continue
        assert item['stamp']>item['issued'] and abs(item['stamp']-item['slot']-300)<=90
        assert abs(item['closeStamp']-item['stamp']-3600)<=90
        assert abs(item['closeStamp']-item['slot']-3900)<=90
    for method in [state['live'],state['live']['flowTest']]:
        metric=method['progress']
        assert metric['n']==method['n'] and metric['hits']==method['hits']
        assert 0<=metric['coverage']<=1
        assert metric['goal']==(100*metric['hits']>76*metric['n'] and metric['n']>=100
                and metric['weeks']>=8 and metric['span']>=56*86400 and metric['coverage']>=0.05
                and metric['hits']>metric['constant'] and metric['missing']==0)
    print('LEDGER',pair,{k:v for k,v in state['live'].items() if k!='recent'},flush=True)
    scan=state['scan']
    assert len(scan['assets'])==6 and 0<=state['now']-scan['slot']<=395
    for field in ['model','flow']:
        a=scan[field]
        assert a['n']+a['flat']+a['pass']+a['missing']+a['pending']==a['valid']<=a['hours']
        assert a['above']<=a['hits']<=a['n']
    if pair==pairs[0]:
        print('SCANNER',scan,flush=True)
    q=next(x for x in state['quotes'] if x['pair']==pair[:-1])
    print('DATA',pair,state['now'],q,'BOOK',s.get('book'),s.get('depthError'),'FLOW',s.get('flow'),s.get('barError'),flush=True)
    if pair==pairs[0]:
        print('SUMMARY',state['quotes'],flush=True)
        for item in state['legacy']:
            print('EVIDENCE',item['symbol'],item['n'],item['hits'],item['fx'],item['methods']['context'],flush=True)
            for matchup in item['methods'].values():
                assert max(matchup['hits'],matchup['base'])<=matchup['n']<=item['n']
    if 'error' in q or not s.get('book') or not s.get('bars'):
        failed.append(pair)
        continue
    assert state['live'] is not None and q['currency'] in ('USD','USDT')
    assert 0<q['bid']<q['ask'] and s['volume']>0 and abs((q['bid']+q['ask'])/2-q['price'])<1e-8
    assert -2<=state['now']-q['stamp']<=100
    assert 0<s['book']['share']<1
    if s.get('flow') is None:
        assert s.get('flowError')=='incomplete' and pair=='PAXGUSDT'
    else:
        assert 0<=s['flow']<=1 and s['trades']>=3
    assert q['venue']=='Kraken' and q['currency']=='USD'
    print('RECENT',pair,s.get('recentAudit'),s.get('historySize'),s.get('historyErrors'))
    if not s.get('recentAudit'):failed.append(pair+' history')
    assert 'side' not in s and 'p' not in s
    assert len(s['bars'])==25 and s['bars'][-1][0]==s['end']<=state['now']
    assert all(b[0]-a[0]==3600 for a,b in zip(s['bars'],s['bars'][1:]))

# Compare the venue clock with the application clock without exposing account data.
try:
    url='https://futures.kraken.com/derivatives/api/v3/tickers'
    check=page.request.get(url,timeout=9000)
    print('PROVIDER',check.status,check.headers.get('date'))
    if check.ok:
        venue=check.json()
        print('DERIVATIVES',venue.get('serverTime'),venue.get('result'))
        for row in venue.get('tickers',[]):
            if row.get('symbol') in {'PF_XBTUSD','PF_ETHUSD','PF_SOLUSD','PF_XRPUSD','PF_BNBUSD','PF_PAXGUSD'}:
                print('CONTRACT',{k:row.get(k) for k in ['symbol','markPrice','indexPrice','openInterest','suspended','fundingRate','lastTime']})
except Exception as e:
    print('PROVIDER',type(e).__name__)
page.close()
for width in [320,360,412,1440]:
    page=browser.new_page(viewport={'width':width,'height':840},locale='es-EC',is_mobile=width<600,has_touch=width<600)
    errs=[]
    page.on('pageerror',lambda e:errs.append(str(e)))
    page.on('request',lambda r:errs.append('broker') if '/broker' in r.url else None)
    assert page.goto('https://smc.utalabs.tech/mesa/spot?modo=dummy',wait_until='domcontentloaded').ok
    page.locator('.pulseLink').click()
    page.locator('#canvas path').first.wait_for(timeout=22000,state='attached')
    assert page.locator('.tile').count()==6
    assert page.locator('#traditional a').count()==5
    assert '6 de 6' in page.locator('#status').inner_text()
    assert page.evaluate('document.documentElement.scrollWidth-innerWidth')<=1,width
    page.locator('#sweep summary').click()
    page.locator('#global summary').click()
    page.wait_for_function("()=>!fetchingWorld&&!!world",timeout=23000)
    contracts=page.evaluate("()=>world")
    if width==320:
        print('GLOBAL',contracts,flush=True)
    assert page.locator('#globalRows .worldRow').count()==len(contracts['rows'])
    assert len(contracts['rows'])>=3
    assert all(r['coin'].startswith('xyz:') for r in contracts['rows'])
    for row in contracts['rows']:
        if row.get('error'):
            assert 'close' not in row
            continue
        assert row['trades']>=row['n']>=0 and 0<=row['intervals']<=12
        if row['n']>0:
            assert row['last']==contracts['slot'] and row['close']>0
        else:
            assert row['hour'] is None
    assert page.evaluate('document.documentElement.scrollWidth-innerWidth')<=1,(width,'global')
    if width==360:
        for group in sorted({r['group'] for r in contracts['rows']}):
            page.locator(f'[data-sector="{group}"]').click()
            assert page.locator('#globalRows .worldRow').count()==sum(r['group']==group for r in contracts['rows'])
        with page.expect_download(timeout=10000) as pending:
            page.locator('#globalCSV').click()
        rows=list(csv.DictReader(io.StringIO(pending.value.path().read_text(encoding='utf-8'))))
        assert {r['contrato'] for r in rows}=={r['coin'] for r in contracts['rows']}
        print('CONTRACT CSV',pending.value.suggested_filename,len(rows),flush=True)
    page.locator('#global summary').click()
    assert page.locator('#scanRows button').count()==6
    assert page.locator('#strategyTotals article').count()==2
    for h in ['short','hour']:
        page.locator(f'[data-horizon="{h}"]').click()
        assert page.locator('#scanRows [data-sort]').count()==6
        assert page.evaluate('document.documentElement.scrollWidth-innerWidth')<=1,(width,h)
        assert page.evaluate("""k=>{let a=[...document.querySelectorAll('#scanRows button')].map(x=>Math.abs(report.scan.assets.find(i=>i.symbol===x.firstElementChild.textContent)[k]??0));return a.every((v,i)=>i===0||a[i-1]>=v)}""",h)
    page.locator('#scanRows button').filter(has_text='SOL').click()
    page.wait_for_function("()=>document.querySelector('#marketSOL').getAttribute('aria-pressed')==='true'&&document.querySelectorAll('#points .row').length===25",timeout=22000)
    page.locator('#sweep summary').click()
    reference={'BTC':'444 de 774','ETH':'403 de 730','SOL':'270 de 503',
               'XRP':'325 de 638','BNB':'411 de 782','PAXG':'463 de 895'}
    for k in (list(reference) if width==360 else ['ETH','BTC']):
        page.locator('#market'+k).click()
        page.wait_for_function('''s=>document.querySelector('#venue').textContent==='Kraken'&&document.querySelector('#market'+s).getAttribute('aria-pressed')==='true'&&document.querySelectorAll('#points .row').length===25''',arg=k,timeout=20000)
        assert k in page.url
        assert page.locator('#price').inner_text()!='—'
        assert page.locator('#bids').inner_text()!='—'
        assert page.evaluate('document.documentElement.scrollWidth-innerWidth')<=1,(width,k)
        assert page.locator('#score').inner_text()!='—'
        assert k+'/USDT' in page.locator('#neuralSource').text_content()
        assert reference[k] in page.locator('#neuralRows').text_content()
        print('VISIBLE',width,k,page.locator('#price').inner_text(),page.locator('#asOf').inner_text())
    page.locator('#redes summary').click()
    assert page.locator('#neuralRows .strategyRow').count()==3
    assert reference[k] in page.locator('#neuralRows').inner_text()
    assert page.evaluate('document.documentElement.scrollWidth-innerWidth')<=1,(width,'networks')
    page.locator('[data-period=weekend]').click()
    assert 'Fines de semana' in page.locator('#neuralSource').inner_text()
    assert page.locator('[data-period=weekend]').get_attribute('aria-pressed')=='true'
    page.locator('[data-period=december]').click()
    assert 'USDT' in page.locator('#baseline').inner_text()
    page.locator('#paired summary').click()
    assert 'Sin filtro' in page.locator('#peerScore').inner_text()
    assert page.evaluate('document.documentElement.scrollWidth-innerWidth')<=1,(width,'paired')
    for code in ['EURUSD','GBPUSD','NAS100','XAUUSD','BTCUSD']:
        page.locator('#otherSymbol').select_option(code)
        assert page.locator('#otherRows .strategyRow').count()>=3
        assert page.evaluate('document.documentElement.scrollWidth-innerWidth')<=1,(width,code)
    page.locator('#skin').click()
    assert page.locator('html').get_attribute('data-skin')=='day'
    page.locator('#shadow summary').click()
    assert page.locator('#flowTestResult').inner_text()
    page.locator('#target summary').click()
    assert page.locator('#targetRows article').count()==2
    assert page.evaluate('document.documentElement.scrollWidth-innerWidth')<=1,(width,'target')
    assert page.locator('#funding').inner_text()
    if width==360:
        for selector in ['#one','#all']:
            with page.expect_download(timeout=15000) as pending:
                page.locator(selector).click()
            file=pending.value
            rows=list(csv.DictReader(io.StringIO(file.path().read_text(encoding='utf-8'))))
            assert rows and all(0<Decimal(r['bid_usd'])<Decimal(r['ask_usd']) for r in rows)
            assert len(set((r['par'],r['origen_utc']) for r in rows))==len(rows)
            assert set(r['par'] for r in rows)==({k+'USD'} if selector=='#one' else {s[:-1] for s in pairs})
            resolved=0
            counts={'model':[0,0],'flow':[0,0]}
            for r in rows:
                if r['fuente_perpetuo']=='Hyperliquid':
                    assert not r['marca_perpetuo_usd'] and not r['indice_perpetuo_usd']
                    assert Decimal(r['marca_perpetuo_usdt'])>0 and Decimal(r['indice_perpetuo_usdt'])>0
                issued=datetime.fromisoformat(r['guardado_utc'])
                slot=datetime.fromisoformat(r['origen_utc'])
                assert 0<=(issued-slot).total_seconds()<=90
                if slot.minute:
                    assert not any(r[field] for field in ['modelo','resultado_modelo','regla_flujo','resultado_flujo','estimacion_alza'])
                if not slot.minute and r['protocolo']=='anterior':
                    assert r['resultado_modelo']==r['resultado_flujo']=='serie_anterior'
                    assert not r['entrada_utc'] and not r['cierre_utc']
                for signal,result in [('modelo','resultado_modelo'),('regla_flujo','resultado_flujo')]:
                    if r[result] not in ['acierto','error']:
                        continue
                    assert r[signal] in ['sube','baja']
                    assert r['protocolo']=='kraken_5_65_v2'
                    start=datetime.fromisoformat(r['entrada_utc'])
                    close=datetime.fromisoformat(r['cierre_utc'])
                    assert close>start>issued
                    assert abs((start-slot).total_seconds()-300)<=90 and abs((close-start).total_seconds()-3600)<=90
                    assert abs((close-slot).total_seconds()-3900)<=90
                    change=Decimal(r['bid_final'])+Decimal(r['ask_final'])-Decimal(r['bid_entrada'])-Decimal(r['ask_entrada'])
                    assert change!=0
                    assert ((change>0)==(r[signal]=='sube'))==(r[result]=='acierto')
                    tally=counts['model' if signal=='modelo' else 'flow']
                    tally[0]+=1
                    tally[1]+=int(r[result]=='acierto')
                    resolved+=1
            if selector=='#all':
                view=page.evaluate('()=>report.scan')
                if view['slot']==max(int(datetime.fromisoformat(r['origen_utc']).timestamp()) for r in rows):
                    for name,(n,hits) in counts.items():
                        assert [view[name]['n'],view[name]['hits']]==[n,hits]
                    print('MATCHED CSV',counts,flush=True)
            print('CSV',selector,file.suggested_filename,len(rows),'scored',resolved,flush=True)
    page.locator('#receipts summary').click()
    page.locator('#canvas').press('ArrowLeft')
    assert page.locator('#hover').inner_text()
    assert 'NaN' not in page.locator('body').inner_text() and not errs,errs
    page.route('**/mesa/spot/pulso*',lambda r:r.abort())
    page.locator('#reload').click()
    page.locator('#status').filter(has_text='Sin actualización').wait_for(timeout=14000)
    assert page.locator('#price').inner_text()=='—'
    assert page.locator('#problem').is_visible()
    assert not errs,errs
    if width==412:
        page.unroute('**/mesa/spot/pulso*')
        for market in ['EURUSD','GBPUSD','NAS100','BTCUSD']:
            response=page.goto('https://smc.utalabs.tech/mesa/inicio?s='+market+'&modo=mesa',wait_until='domcontentloaded',timeout=18000)
            assert response.ok
            page.locator('#ticker').filter(has_text=market).wait_for(state='attached',timeout=12000)
            assert page.locator('a[href="/mesa/spot/mercados"]').count()>0
            print('LEGACY navigation',market,'overflow',page.evaluate('document.documentElement.scrollWidth-innerWidth'))
    print('VERIFIED controls, clock and offline protection',width)
    page.close()
browser.close()
assert not failed,failed
p.stop()
