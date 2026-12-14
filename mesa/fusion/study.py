"""AliceLabs fusion. Run from the repository root. Persist aggregate scores only."""
import sys, os, json, time, hashlib
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
import numpy as np
import pandas as pd
from ensemble import NAMES,TEST,END,panel,combine,choose
ROOT=Path(__file__).resolve().parents[1]
sys.path[:0]=[str(ROOT/'history'),str(ROOT/'spot')]
from replay import MARKETS, AUX,FRED,fetch,predictors,replay
from spot_data import spot,four_hour
OUT=Path('output')
OUT.mkdir(exist_ok=True)
def rounded(a):
    return round(float(a),7) if np.isfinite(a) else None

def summary(z):
    d=z[z.valid & (z.move!=0)]
    if not len(d):return {'n':0,'hits':0,'up':0,'rate':None}
    y=d.move.gt(0)
    correct=(d.p>.5)==y
    n=len(d)
    return dict(n=n,hits=int(correct.sum()),up=int(y.sum()),rate=rounded(correct.mean()),
        brier=rounded(((d.p-y.astype(float))**2).mean()),
        majority=int((d.Prior.gt(.5)==y).sum()),
        oldPrice=int((d.oldPrice.gt(0)==y).sum()) if 'oldPrice' in d else None,
        oldProb=int((d.oldProb.gt(.5)==y).sum()) if 'oldProb' in d else None)

def blocks(z,h4):
    # Paired circular block bootstrap, about a month per block.
    ok=((z.p>.5)==(z.move>0)).to_numpy().astype(float)
    diff=ok-(z.move>0).to_numpy()
    size=80 if h4 else 20
    n=len(ok)
    rng=np.random.default_rng(733)
    starts=rng.integers(n,size=(1500,int(np.ceil(n/size))))
    idx=((starts[:,:,None]+np.arange(size))%n).reshape(1500,-1)[:,:n]
    return {k:[rounded(a) for a in np.quantile(v[idx].mean(axis=1),[.025,.975])]
            for k,v in [('interval',ok),('liftVsUp',diff)]}

def price(d):
    pred=d.base*(1+d.estimate/1e4)
    actual=d.base*(1+d.move/1e4)
    return dict(mae=rounded((pred-actual).abs().mean()),same=rounded((d.base-actual).abs().mean()),
                old=rounded(((d.oldPrice-d.move)*d.base/1e4).abs().mean()) if 'oldPrice' in d else None)
def analyze(name,z,coverage,n_train,h4=False):
    z,threshold=choose(combine(z))
    frame=z[(z.end>=TEST)&(z.end<END)]
    assert len(frame)>450 and frame.index.is_monotonic_increasing
    complete=frame[frame.valid]
    test=complete[complete.move!=0]
    chosen=test[test.selected]
    out=dict(schema=1,name=name,sha=os.environ.get('GITHUB_SHA'),made=int(time.time()),
        first=str(complete.end.min().date()),last=str(complete.end.max().date()),sources=coverage,
        training=n_train,horizon='4h' if h4 else '1d',
        rows=len(complete),missing=int((~frame.valid).sum()),flat=len(complete)-len(test),
        all=summary(test),price=price(complete),**blocks(test,h4),selected=summary(chosen),threshold=rounded(threshold),
        over70=summary(test[(test.p-.5).abs()>=.2]),drifts=int(frame.drifts.iloc[-1]-frame.drifts.iloc[0]),
        annual={str(year):dict(all=summary(g),selected=summary(g[g.selected]),price=price(g))
                for year,g in complete.groupby(complete.end.dt.year)},experts={})
    for col in [*NAMES,'pool','stack']:
        score=test[col]
        out['experts'][col]=dict(hits=int(((score>.5)==(test.move>0)).sum()),
             brier=rounded(((score-(test.move>0).astype(float))**2).mean()),
             weight=rounded(test['w'+col].mean()) if col in NAMES else None)
    if h4:
        trades=complete[complete.selected]
        net=np.where(trades.p>.5,trades.long,trades.short)
        out['simulation']=dict(n=len(net),win=int((net>0).sum()),sumBP=rounded(net.sum()),
                               averageBP=rounded(net.mean()) if len(net) else None)
    else:
        # Common-case comparison and a pre-specified example.
        assert test.oldPrice.notna().all()
        window=complete[complete.end==pd.Timestamp('2024-01-29')]
        if len(window):
            r=window.iloc[0]
            out['example']=dict(origin=str(window.index[0].date()),day=str(r.end.date()),p=rounded(r.p),
                forecast=rounded(r.base*(1+r.estimate/1e4)),actual=rounded(r.base*(1+r.move/1e4)),
                previous=rounded(r.base*(1+r.oldPrice/1e4)),selected=bool(r.selected))
        extended=z[(z.end>=END)&z.valid]
        if len(extended):out['extension']=dict(all=summary(extended),selected=summary(extended[extended.selected]),last=str(extended.end.max().date()))
    # Re-run the combiner without the tail. A later outcome must never change an earlier probability.
    cut=frame.index[len(frame)//2]
    partial=combine(z.loc[:cut].copy())
    assert np.allclose(partial.p,z.loc[:cut].p,atol=1e-12)
    out['traceHash']=hashlib.sha256(complete[['p','estimate','move']].round(7).to_csv().encode()).hexdigest()
    print('RESULT',name,out['all'],out['selected'],out['price'],flush=True)
    (OUT/(name+'.json')).write_text(json.dumps(out,allow_nan=False,indent=2))

def daily(name,data,spot_frame=None):
    s='XAUUSD' if spot_frame is not None else name
    p=data[s]
    assert p is not None and (p.index[0]<pd.Timestamp('2017-01-01'))
    base,tech,cov=predictors(s,data)
    assert len(cov)>=6
    if spot_frame is not None:base['spread']=spot_frame.cost
    old,_=replay(p,base,tech)
    x=base.copy()
    if spot_frame is not None:x=x.join(spot_frame[['intraRange','trendNY','costNY']])
    ret=p.pct_change(fill_method=None)
    x['returnRank']=ret.rolling(30).rank(pct=True)
    x['ratio']=ret.rolling(5).std()/ret.rolling(60).std()
    x['advance']=ret.gt(0).rolling(10).mean()
    x['overnight']=p.index.to_series().diff().dt.days
    x=x.replace([np.inf,-np.inf],np.nan).fillna(0)
    end=p.index.to_series().shift(-1)
    move=(p.shift(-1)/p-1)*1e4
    valid=(end-p.index).dt.days.between(1,5)
    z=panel(p,x,end,move.to_numpy(),valid.to_numpy())
    old=old.set_index('origin')
    z['oldPrice']=old.bp
    z['oldProb']=old.pUp
    assert np.allclose(z.loc[z.valid,'move'],old.move.reindex(z.index[z.valid]),atol=1e-6)
    analyze(name,z,cov,int((p.index<TEST).sum()))
    return x,cov

def main(group):
    markets=['XAUUSD'] if group=='spot' else list(MARKETS)
    keys=[*AUX,*FRED,'GPR',*['COT'+s for s in markets]]
    if group=='daily':keys+=markets
    with ThreadPoolExecutor(5) as pool:
        jobs={k:pool.submit(fetch,k) for k in keys}
        if group=='spot':df,h=spot()
        data={k:j.result() for k,j in jobs.items()}
    if group=='spot':
        data['XAUUSD']=df.mid
        base,cov=daily('SPOT',data,df)
        p,x,end,move,valid,costs=four_hour(h,base)
        z=panel(p,x,end,move,valid,True).join(costs)
        analyze('SPOT4H',z,cov,int((p.index<TEST).sum()),True)
    else:
        for name in markets:daily(name,data)

if __name__=='__main__':
    main(sys.argv[1])
