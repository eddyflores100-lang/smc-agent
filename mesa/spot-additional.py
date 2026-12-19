"""Evaluate the locked pair without retraining. Do not fill gaps in the archives."""
from pathlib import Path
import json
import sys
import numpy as np
import pandas as pd
sys.path.insert(0,str(Path(__file__).resolve().parent/'benchmark'))
from compare import engine,base
from train import observations,daily,H,weekly,month,sample,OUT
sys.path.insert(0,str(base/'challenge'))
from rolling import recent


def check(source,label,macro,model):
    x,d,p=observations(source,macro)
    mid=(source.bid+source.ask)/2
    windows=pd.DataFrame({n:mid.reindex(x.index-pd.Timedelta(minutes=n)).values for n in range(240,-1,-5)},index=x.index).dropna()
    if windows.empty:raise ValueError('No quality-controlled windows')
    idx=windows.index
    xs=[[int(t.timestamp()),a.tolist(),float(v) if pd.notna(v) else None,c.tolist()] for t,a,v,c in
         zip(idx,windows.values,p.loc[idx,1440].to_numpy(),x.loc[idx,macro.columns].values)]
    preds=engine(xs,model)
    rows=pd.DataFrame([v['sides'] for v in preds],index=idx)
    y=d.sign.reindex(idx)
    print('COHORT',label,idx.min(),idx.max(),len(rows),flush=True)
    report=dict(first=idx.min().isoformat(),last=idx.max().isoformat(),n=len(rows),days=len(set(idx.date)),strategies={})
    start=source.reindex(idx)
    end=source.reindex(idx+H)
    assert end.notna().all().all()
    for name,side in rows.items():
        q=side.ne(0)
        agree=side.eq(y)
        common=q&rows.base.ne(0)
        above=np.where(side>0,end.bid.values>start.ask.values,end.ask.values<start.bid.values)
        r=dict(n=int(q.sum()),hits=int(agree.sum()),up=int((q&(y>0)).sum()),above=int((q&above).sum()),
            common=int(common.sum()),baseHits=int((common&rows.base.eq(y)).sum()),commonHits=int((agree&common).sum()))
        report['strategies'][name]=r
        print('SCORE',label,name,r,flush=True)
    return report


def run():
    m=json.loads((base/'technical-weights.mjs').read_text().split('export default ')[-1])
    model=OUT/'fixed.json'
    model.write_text(json.dumps(m,allow_nan=False))
    macro=daily()
    archive=month((2026,10))
    extra=sample(weekly.week(44))
    assert archive.index.max()<extra.index.min()
    # The first four hours after any gap remain ineligible.
    october=pd.concat([archive,extra.loc[:'2026-10-31']])
    periods={'october':check(october.loc['2026-10-01':],'october',macro,model)}
    last=sample(weekly.week(49))
    new=recent(last)
    if not new.empty:
        periods['december']=check(new,'december',macro,model)
    else:
        print('December 7 to 18 is not scored. No replacement data or invented results.')
    print('EVIDENCE',json.dumps(periods,separators=(',',':'),allow_nan=False))


if __name__=='__main__':run()
