"""Only public GETs on the published application. No account interaction."""
import json, time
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
    assert state['pair']==pair and abs(state['now']-time.time())<90
    assert len(state['legacy'])==5
    s=state['selected']
    q=next(x for x in state['quotes'] if x['pair']==pair)
    print('DATA',pair,state['now'],q,'BOOK',s.get('book'),s.get('depthError'),'FLOW',s.get('flow'),s.get('barError'),flush=True)
    if pair==pairs[0]:print('SUMMARY',state['quotes'],flush=True)
    if 'error' in q or not s.get('book') or not s.get('bars'):
        failed.append(pair)
        continue
    assert state['live'] is not None and q['currency'] in ('USD','USDT')
    assert 0<q['bid']<q['ask'] and q['volume']>0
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

browser.close()
assert not failed,failed
p.stop()
