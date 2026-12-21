"""Exploratory delayed forecasts. No orders, tuning on test years or synthetic prices."""
import json
import sys
import subprocess
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor

import numpy as np
import pandas as pd
from sklearn.linear_model import LogisticRegression
from sklearn.preprocessing import StandardScaler

here=Path(__file__).resolve().parent
sys.path[:0]=[str(here.parent/'radar'),str(here.parent/'challenge')]
from train import sample,month,weekly,NY,H,OUT
from rolling import recent

delay=pd.Timedelta(minutes=5)


def models(lines,path=None):
    cmd=['node',str(here/'review.mjs')]+([str(path)] if path else [])
    run=subprocess.run(cmd,input=lines,text=True,stdout=subprocess.PIPE,check=True)
    return [json.loads(v) for v in run.stdout.splitlines()]


def observe(q):
    assert q.index.is_unique and q.index.is_monotonic_increasing
    local=q.index.tz_convert(NY)
    idx=q.index[(local.minute==0)&(local.hour<16)&(local.dayofweek<5)]
    mid=(q.bid+q.ask)/2
    tape=pd.DataFrame({j:mid.reindex(idx-delay*j).values for j in range(48,-1,-1)},index=idx).dropna()
    spread=((q.ask-q.bid)/mid*1e4).reindex(tape.index)
    lines=[json.dumps([int(t.timestamp()),v.tolist(),float(s)],separators=(',',':'),allow_nan=False)+'\n'
           for t,v,s in zip(tape.index,tape.values,spread.values)]
    raw=models(''.join(lines))
    assert len(raw)==len(lines)
    valid=np.array([r is not None for r in raw])
    ix=tape.index[valid]
    print('INPUTS',len(idx),len(tape),len(ix),ix.min(),ix.max(),flush=True)
    # Labels are joined only after all proposal features have been computed.
    a,b=[q.reindex(ix+d).set_axis(ix) for d in [delay,H+delay]]
    delta=((b.ask+b.bid)*1e6).round()-((a.ask+a.bid)*1e6).round()
    y=np.sign(delta.to_numpy())
    return ix,[l for l,v in zip(lines,valid) if v],[r for r in raw if r],y,a,b


def fit(x,train,target,c):
    scaler=StandardScaler().fit(x[train])
    z=scaler.transform(x).clip(-4,4)
    m=LogisticRegression(C=c,max_iter=600).fit(z[train],target[train])
    return m.predict_proba(z)[:,1],dict(center=scaler.mean_.tolist(),scale=scaler.scale_.tolist(),
                        bias=float(m.intercept_[0]),w=m.coef_[0].tolist())


def main():
    keys=[(y,m) for y in range(2016,2027) for m in range(1,13) if (y,m)<=(2026,10)]
    with ThreadPoolExecutor(4) as tp:
        q=pd.concat(tp.map(month,keys))
    ext=pd.concat([sample(weekly.week(w)) for w in range(44,50)])
    assert q.index.max()<ext.index.min()
    more=recent(ext)
    print('INPUT MONTHS',len(keys),'WEEKLY',len(ext),'EXTRA',len(more),flush=True)
    q=pd.concat([q,ext,more]) if not more.empty else pd.concat([q,ext])
    ix,lines,raw,y,a,b=observe(q)
    def span(start,stop):
        return (ix>=pd.Timestamp(start,tz='UTC'))&(ix+delay+H<pd.Timestamp(stop,tz='UTC'))
    move=np.isfinite(y)&(y!=0)
    train=span('2016-01-01','2024-01-01')&move
    reviewer=span('2024-01-01','2025-01-01')&move
    calibration=span('2025-01-01','2026-01-01')
    test=span('2026-01-01','2026-12-19')
    assert train.sum()>25000 and min(reviewer.sum(),calibration.sum(),test.sum())>3000
    for left,right in zip([train,reviewer,calibration],[reviewer,calibration,test]):
        assert ix[left].max()+H+delay<ix[right].min()
    expert,x,neg,pos=map(np.asarray,zip(*raw))
    p,first=fit(x,train,y>0,.001)
    side=np.where(p>=.5,1,-1)
    opponent=np.sign(expert-.5)
    design=np.column_stack([abs(p-.5),side*(expert-.5),abs(p-expert),np.where(side[:,None]>0,pos,neg)])
    score,check=fit(design,reviewer,side==y,.003)
    cut=float(np.quantile(score[calibration],.9))
    selected=score>=cut
    model=dict(version='xau-review-1',proposal=first,reviewer=check,cut=cut)
    dest=OUT/'research.json'
    dest.write_text(json.dumps(model,separators=(',',':'),allow_nan=False))
    replay=models(''.join(l for l,keep in zip(lines,test) if keep),dest)
    for name,val in [('p',p),('score',score),('direction',side),('accepted',selected),('opponent',opponent)]:
        assert np.allclose([r[name] for r in replay],val[test],atol=1e-10,rtol=0),name
    print('JS PARITY',len(replay),flush=True)
    def report(mask):
        valid=mask&move
        signal=valid&selected
        n=int(signal.sum())
        above=np.where(side>0,b.bid.to_numpy()>a.ask.to_numpy(),b.ask.to_numpy()<a.bid.to_numpy())
        up=int((signal&(y>0)).sum())
        assert not (signal&(opponent==0)).any()
        counts=dict(hours=int(mask.sum()),missing=int((mask&~np.isfinite(y)).sum()),flat=int((mask&(y==0)).sum()),
          allN=int(valid.sum()),allHits=int((valid&(side==y)).sum()),selected=int((mask&selected).sum()),
          n=n,hits=int((signal&(side==y)).sum()),technical=int((signal&(opponent==y)).sum()),up=up,
          constant=max(up,n-up),above=int((signal&above).sum()),conflicts=int((signal&(side!=opponent)).sum()))
        assert counts['above']<=counts['hits']<=n and counts['allN']+counts['missing']+counts['flat']==counts['hours']
        return counts
    periods={'all':test,'early':test&(ix.month<=9),'late':test&(ix.month>=10),'december':test&(ix.month==12)}
    summary=dict(train=int(train.sum()),reviewer=int(reviewer.sum()),calibration=int(calibration.sum()),
      first=str(ix[test].min()),last=str(ix[test].max()),periods={k:report(v) for k,v in periods.items()})
    for k,v in summary['periods']['all'].items():
        if k!='constant':assert v==summary['periods']['early'][k]+summary['periods']['late'][k]
    print('DELAYED',json.dumps(summary,separators=(',',':'),allow_nan=False))
    print('FROZEN',dest.read_text())
    cases=[(l,r) for l,r in zip((l for l,keep in zip(lines,test) if keep),replay)]
    for flag in [False,True]:
        l,r=next((l,r) for l,r in cases if r['accepted']==flag)
        print('FIXTURE',json.dumps([json.loads(l),r],separators=(',',':'),allow_nan=False))


if __name__=='__main__':main()
