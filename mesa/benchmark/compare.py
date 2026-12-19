"""Compare directions on common hourly origins and separately on common signals."""
import json
import sys
import subprocess
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
import numpy as np
import pandas as pd
from sklearn.preprocessing import StandardScaler
from sklearn.linear_model import LogisticRegression
from sklearn.ensemble import GradientBoostingClassifier
base=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(base/'radar'))
from train import sample,month,observations,weekly,daily,H,SEED,OUT


def engine(rows,path=None):
    cmd=['node',str(base/'benchmark'/'batch.mjs')]+([str(path)] if path else [])
    raw=subprocess.run(cmd,input=''.join(json.dumps(row,allow_nan=False,separators=(',',':'))+'\n' for row in rows),
                       text=True,capture_output=True)
    if raw.returncode:
        raise ValueError(raw.stderr[-1600:])
    values=[json.loads(row) for row in raw.stdout.splitlines()]
    assert len(values)==len(rows)
    return values


def fit(features,idx,target):
    learn=(idx+H).year<=2021
    select=(idx.year>=2022)&((idx+H).year<=2023)
    test=idx.year>=2024
    assert idx[learn].max()+H<idx[select].min() and idx[select].max()+H<idx[test].min()
    print('train, calibration, evaluation',learn.sum(),select.sum(),test.sum())
    s=StandardScaler().fit(features[learn])
    z=np.clip(s.transform(features),-4,4)
    clf=LogisticRegression(C=.002,max_iter=500,random_state=SEED).fit(z[learn],target[learn])
    g=GradientBoostingClassifier(n_estimators=42,learning_rate=.07,max_depth=2,min_samples_leaf=250,random_state=SEED)
    g.fit(z[learn],target[learn])
    pred=(g.predict_proba(z)[:,1]+clf.predict_proba(z)[:,1])/2
    cut=float(np.quantile(np.abs(pred[select]-.5),.9))
    trees=[]
    for e in g.estimators_[:,0]:
        t=e.tree_
        trees.append([[int(t.feature[j]),t.threshold[j],int(t.children_left[j]),int(t.children_right[j]),
                       g.learning_rate*t.value[j,0,0]] for j in range(t.node_count)])
    prior=g.init_.class_prior_
    return dict(version='tech-h1-1',center=s.mean_.tolist(),scale=s.scale_.tolist(),coef=clf.coef_[0].tolist(),
                bias=float(clf.intercept_[0]),prior=float(np.log(prior[1]/prior[0])),trees=trees,cutoff=cut),pred


def run():
    macro=daily()
    keys=[(y,m) for y in range(2011,2027) for m in range(1,13) if (y,m)<=(2026,9)]
    with ThreadPoolExecutor(5) as pool:
        q=pd.concat(pool.map(month,keys))
    ext=pd.concat([sample(weekly.week(n)) for n in range(44,50)]).loc['2026-11-01':'2026-12-04']
    q=pd.concat([q,ext])
    x,d,p=observations(q,macro)
    assert len(x.loc['2024':'2026-09'])==11218 and len(x.loc['2026-11':])==396
    # Tighten data quality equally across all competitors. No interpolation or future prices.
    mid=(q.bid+q.ask)/2
    panel=pd.DataFrame({k:mid.reindex(x.index-pd.Timedelta(minutes=k)).values for k in range(240,-1,-5)},index=x.index).dropna()
    idx=panel.index
    day=p.loc[idx,1440].to_numpy()
    raw=[[int(t.timestamp()),v.tolist(),float(s) if pd.notna(s) else None,context.tolist()]
        for t,v,s,context in zip(idx,panel.values,day,x.loc[idx,macro.columns].values)]
    f=np.asarray(engine(raw))
    y=d.sign.reindex(idx).to_numpy()
    model,pred=fit(f,idx,y>0)
    path=OUT/'technical.json'
    path.write_text(json.dumps(model,allow_nan=False,separators=(',',':')))
    start=np.flatnonzero(idx.year>=2024)[0]
    cases=raw[start:]
    results=engine(cases,path)
    assert np.max(np.abs(np.array([r['p'] for r in results])-pred[start:]))<1e-9
    signals=pd.DataFrame([r['sides'] for r in results],index=idx[start:])
    assert signals.isin([-1,0,1]).all().all()
    idx=signals.index
    y=y[start:]
    begin=q.reindex(idx)
    end=q.reindex(idx+H)
    long_ok=end.bid.values>begin.ask.values
    short_ok=end.ask.values<begin.bid.values
    stats={}
    # Agreement variants are exploratory, reported in addition to every original attempt.
    assert (signals.duo.ne(0) <= signals.base.ne(0)).all()
    assert (signals.duo.ne(0) <= signals.trained.ne(0)).all()
    for name,mask in [('archive',idx<'2026-10-01'),('recent',idx>='2026-11-01')]:
        stats[name]={'n':int(mask.sum()),'strategies':{}}
        for k in signals:
            side=signals[k].values
            valid=mask&(side!=0)
            both=valid&(signals.base.values!=0)
            hit=valid&(side==y)
            above=valid&np.where(side>0,long_ok,short_ok)
            r=dict(n=int(valid.sum()),hits=int(hit.sum()),up=int((valid&(y>0)).sum()),above=int(above.sum()),
                   common=int(both.sum()),commonHits=int((both&hit).sum()),baseHits=int((both&(signals.base.values==y)).sum()))
            print('RATING',name,k,r,flush=True)
            stats[name]['strategies'][k]=r
    model['observed']=stats
    refs=[dict(case=cases[i],prediction=results[i]) for i in (50,200,-50,-1)]
    (OUT/'technical-tests.json').write_text(json.dumps(refs,allow_nan=False,separators=(',',':')))
    path.write_text(json.dumps(model,allow_nan=False,separators=(',',':')))
    print('Identical inference confirmed on',len(idx),'held-out hourly quotes, including',stats['recent']['n'],'from November and December')


if __name__=='__main__':run()
