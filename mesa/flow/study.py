"""Frozen 1h direction test. Only time-adjacent observations count as outcomes."""
import io, hashlib, json, subprocess, zipfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from datetime import datetime, timezone
import requests
import numpy as np
from sklearn.preprocessing import StandardScaler
from sklearn.linear_model import LogisticRegression
from scipy.special import expit

HERE=Path(__file__).parent
ROOT='https://data.binance.vision/data/spot/monthly/klines'
MONTHS=[f'{y}-{m:02}' for y in range(2023,2027) for m in range(1,13) if (y,m)<=(2026,11)]
PAIRS=['BTCUSDT','ETHUSDT','SOLUSDT','XRPUSDT','BNBUSDT','PAXGUSDT']
DAYS=[f'2026-12-{d:02}' for d in range(1,19)]
def stamp(year,month=1):return int(datetime(year,month,1,tzinfo=timezone.utc).timestamp())

def raw(key):
    symbol,month=key
    title=f'{symbol}-1h-{month}'
    root=ROOT.replace('/monthly/','/daily/') if len(month)==10 else ROOT
    path=f'{root}/{symbol}/1h/{title}.zip'
    for attempt in range(3):
        try:
            r=requests.get(path,timeout=18)
            if r.status_code==404:return None
            r.raise_for_status()
            check=requests.get(path+'.CHECKSUM',timeout=18)
            check.raise_for_status()
            assert hashlib.sha256(r.content).hexdigest()==check.text.split()[0]
            with zipfile.ZipFile(io.BytesIO(r.content)) as z:
                assert z.namelist()==[title+'.csv']
                assert z.infolist()[0].file_size<2000000
                data=z.read(title+'.csv').decode().strip()
            assert 1<=len(data.splitlines())<=31*24
            return data
        except Exception:
            if attempt==2:raise

def tally(test,signal,y,p,baseline):
    valid=test&(signal!=0)
    hits=signal[valid]==y[valid]
    up=y[valid]>0
    return dict(hours=int(test.sum()),n=len(hits),hits=int(hits.sum()),up=int(up.sum()),
        priceHits=int((baseline[valid]==y[valid]).sum()),differences=int((baseline[valid]!=signal[valid]).sum()),callsUp=int((signal[valid]>0).sum()),
        errors=int((~hits).sum()),brier=round(float(np.mean((p[valid]-up)**2)),7) if len(hits) else None)

def study(symbol):
    with ThreadPoolExecutor(4) as pool:
        files=list(pool.map(raw,[(symbol,m) for m in MONTHS+DAYS]))
    missing=[m for m,f in zip(MONTHS+DAYS,files) if not f]
    print('CHECKED',symbol,len(files)-len(missing),'missing',missing,flush=True)
    src='\n'.join(f for f in files if f)
    proc=subprocess.run(['node',str(HERE/'features.mjs')],text=True,input=src,capture_output=True,check=True)
    a=np.array([json.loads(x) for x in proc.stdout.splitlines()])
    assert len(a)>12000
    aligned=np.diff(a[:,0])==3600
    y=np.sign(np.diff(a[:,1]))[aligned]
    t=a[:-1,0][aligned]
    x=a[:-1,2:][aligned]
    assert (np.diff(t)>0).all() and (t%3600==0).all()
    learn=(t+3600<stamp(2025))&(y!=0)
    cal=(t>=stamp(2025))&(t+3600<stamp(2026))&(y!=0)
    test=(t>=stamp(2026))&(t+3600<stamp(2026,12))&(y!=0)
    assert min(learn.sum(),cal.sum(),test.sum())>3000
    assert t[learn].max()+3600<t[cal].min() and t[cal].max()+3600<t[test].min()
    def fit(features):
        scale=StandardScaler().fit(features[learn])
        z=scale.transform(features).clip(-4,4)
        model=LogisticRegression(C=.001,solver='lbfgs',max_iter=500).fit(z[learn],y[learn]>0)
        p=expit(z@model.coef_[0]+model.intercept_[0])
        return p,dict(w=model.coef_[0].tolist(),bias=float(model.intercept_[0]),mean=scale.mean_.tolist(),scale=scale.scale_.tolist())
    simple,_=fit(x[:,:10])
    base=np.where(simple>=.5,1,-1)
    p,model=fit(x)
    cut=float(np.quantile(abs(p[cal]-.5),.90))
    direction=np.where(p>=.5,1,-1)
    side=np.where(abs(p-.5)>=cut,direction,0)
    weekend=np.isin((t//86400+3)%7,[5,6])
    stats={k:tally(section,side,y,p,base) for k,section in [('total',test),('weekend',test&weekend),('weekday',test&~weekend)]}
    stats['all']=tally(test,direction,y,p,base)
    recent=(t>=stamp(2026,12))&(t+3600<stamp(2026,12)+18*86400)&(y!=0)
    stats['december']=tally(recent,side,y,p,base)
    stats['decemberAll']=tally(recent,direction,y,p,base)
    assert recent.sum()>350 and t[test].max()+3600<t[recent].min()
    rawtest=(t>=stamp(2026))&(t+3600<stamp(2026,12))
    report=dict(model=model,cut=cut,stats=stats,training=int(learn.sum()),calibration=int(cal.sum()),
                missing=missing,flat=int((rawtest&(y==0)).sum()),first=int(min(t[test])),last=int(max(t[test])))
    locked=json.loads((HERE.parent/'flow-data.mjs').read_text().split('export default ')[1])[symbol]
    for field in ['w','mean','scale','bias']:
        assert np.allclose(locked['model'][field],model[field],rtol=1e-10,atol=1e-10)
    assert abs(locked['cut']-cut)<1e-10
    for k in ['total','weekend','weekday','all']:
        for key in ['hours','n','hits','priceHits']:assert stats[k][key]==locked['stats'][k][key]
    print('RESULT',symbol,json.dumps(report,separators=(',',':'),allow_nan=False),flush=True)
    i=np.flatnonzero(test)[-1]
    print('PARITY',symbol,json.dumps([x[i].tolist(),p[i]],separators=(',',':')),flush=True)
    return a

if __name__=='__main__':
    from peers import compare
    compare({pair:study(pair) for pair in PAIRS},stamp)
