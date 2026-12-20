"""Only public GETs on the published application. No account interaction."""
import json, time
from urllib.request import urlopen
URL='https://smc.utalabs.tech/mesa/spot/pulso?par='
pairs=['BTCUSDT','ETHUSDT','SOLUSDT','XRPUSDT','BNBUSDT','PAXGUSDT']
for pair in pairs:
    with urlopen(URL+pair,timeout=25) as r: state=json.load(r)
    assert state['pair']==pair and abs(state['now']-time.time())<90
    assert len(state['legacy'])==5 and state['live'] is not None
    s=state['selected']
    q=next(x for x in state['quotes'] if x['pair']==pair)
    print('DATA',pair,state['now'],q,'BOOK',s.get('book'),s.get('depthError'),'FLOW',s.get('flow'),s.get('barError'),flush=True)
    if pair==pairs[0]:print('SUMMARY',state['quotes'],flush=True)
    assert 'error' not in q and 0<q['bid']<q['ask'] and q['volume']>0
    assert -2<=state['now']-q['stamp']<=100
    assert 0<s['book']['share']<1 and 0<=s['flow']<=1
    assert 'side' not in s and 'p' not in s
    assert len(s['bars'])==25 and s['bars'][-1][0]==s['end']<=state['now']
    assert all(b[0]-a[0]==3600 for a,b in zip(s['bars'],s['bars'][1:]))
