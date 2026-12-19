"""Disjoint, locked forecasts. Announcements are joined after prediction for attribution."""
import sys
import json
import subprocess
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
import numpy as np
import pandas as pd
here=Path(__file__).resolve().parent
base=here.parent
sys.path.insert(0,str(base/'radar'))
from train import sample,month,observations,weekly,daily,H
from sklearn.linear_model import LogisticRegression

def classify(q,macro,expected):
    x,d,p=observations(q,macro)
    mid=(q.bid+q.ask)/2
    prices=pd.DataFrame({k:mid.reindex(x.index-pd.Timedelta(minutes=k)).values for k in range(240,-1,-5)},index=x.index).dropna()
    ix=prices.index
    print('Cohort',ix.min(),ix.max(),len(ix),'expected',expected,flush=True)
    if expected is not None:assert len(ix)==expected,(len(ix),expected)
    args=[[int(t.timestamp()),a.tolist(),float(v) if pd.notna(v) else None,c.tolist()]
          for t,a,v,c in zip(ix,prices.values,p.loc[ix,1440].values,x.loc[ix,macro.columns].values)]
    preds=subprocess.run(['node',str(here/'read-models.mjs')],
            input=''.join(json.dumps(r,separators=(',',':'),allow_nan=False)+'\n' for r in args),
            stdout=subprocess.PIPE,text=True,check=True)
    df=pd.DataFrame([json.loads(s) for s in preds.stdout.splitlines()],index=ix)
    df['y']=d.sign.loc[ix]
    df['absMove']=(d.target.loc[ix]/d.origin.loc[ix]-1).abs()*100
    a=q.reindex(ix)
    b=q.reindex(ix+H)
    df['longOK']=b.bid.values>a.ask.values
    df['shortOK']=b.ask.values<a.bid.values
    return df

def count(g,k):
    v=g.loc[g[k]!=0]
    up=v.y>0
    correct=v[k]==v.y
    out=dict(n=len(v),hits=int(correct.sum()),up=int(up.sum()),hitsUp=int((correct&up).sum()),callsUp=int((v[k]>0).sum()))
    out['above']=int(np.where(v[k]>0,v.longOK,v.shortOK).sum())
    if up.any() and (~up).any():out['balanced']=round(float((correct[up].mean()+correct[~up].mean())/2),6)
    if k in ['base','trained','blend','symmetric'] and len(v):
        p=v[dict(base='primary',trained='technical',blend='blendP',symmetric='symmetricP')[k]]
        out['brier']=round(float(((p-up.astype(float))**2).mean()),6)
        out['meanConfidence']=round(float((p-.5).abs().mean()+.5),6)
    return out

def alternative(learn,d):
    # All five base estimators predate 2022. The quality gate never enters this model.
    names=['linear','session','neural','tree','technical']
    assert learn.index.min().year==2022 and learn.index.max()+H<d.index.min()
    assert (learn.index+H).max().year==2023 and len(learn)>6000
    train=(learn[names]-.5)*20
    models={}
    for name,intercept in [('blend',True),('symmetric',False)]:
        models[name]=fit_fusion(learn,d,names,train,name,intercept)
    return models

def fit_fusion(learn,d,names,train,name,intercept):
    model=LogisticRegression(C=.002,solver='lbfgs',fit_intercept=intercept,max_iter=500).fit(train,learn.y>0)
    cut=float(np.quantile(np.abs(model.predict_proba(train)[:,1]-.5),.90))
    d[name+'P']=model.predict_proba((d[names]-.5)*20)[:,1]
    d[name]=np.where((d[name+'P']-.5).abs()>=cut,np.sign(d[name+'P']-.5),0).astype(int)
    common=d[d[name].ne(0)&d.base.ne(0)]
    return dict(columns=names,coefficients=model.coef_[0].tolist(),bias=float(model.intercept_[0]),
            cutoff=cut,training=len(learn),shared={k:count(common,k) for k in ['base',name]})

def full_hours(q):
    # Event risk must also include high-spread hours. Require both observed endpoints.
    prices=q.mean(axis=1)
    origins=q.index[q.index.minute==0]
    change=prices.reindex(origins+H).values/prices.reindex(origins)-1
    return pd.DataFrame(dict(y=np.sign(change),absMove=change.abs()*100)).dropna()

def main():
    macro=daily()
    months=[(y,m) for y in range(2022,2027) for m in range(1,13) if (2022,1)<=(y,m)<=(2026,9)]
    with ThreadPoolExecutor(4) as tp:
        q=pd.concat(tp.map(month,months))
    # First 4h after a weekend cannot cross archive boundaries. Match production cohorts.
    old=classify(q.loc['2024-01-01':'2026-09-30'],macro,11218)
    ext=pd.concat([sample(weekly.week(n)) for n in range(44,50)])
    archive=month((2026,10))
    assert archive.index.max()<ext.index.min()
    october=classify(pd.concat([archive,ext.loc[:'2026-10-31']]).loc['2026-10-01':],macro,232)
    recent=classify(ext.loc['2026-11-01':'2026-12-04'],macro,396)
    d=pd.concat([old,october,recent])
    assert d.index.is_unique and d.index.is_monotonic_increasing
    historic=classify(q.loc['2022':'2023'],macro,None)
    fusion=alternative(historic,d)
    print('Five inputs',fusion,flush=True)
    assert (d.index.year>=2024).all() and len(d)==11846
    reports={}
    for name,frame in [('old',old),('october',october),('recent',recent),('combined',d)]:
        reports[name]={k:count(d.loc[frame.index],k) for k in ['base','trained','duo','joint','blend','symmetric']}
    for k,n,h in [('base',2085,1057),('trained',1399,750),('duo',452,259),('joint',2915,1494)]:
        got=reports['combined'][k]
        print('Reproduced',k,got,flush=True)
        assert (got['n'],got['hits'])==(n,h),'Published cohort mismatch'
    releases=pd.read_csv(base/'review'/'release-times.csv')
    stamp=pd.to_datetime(releases.timestamp,unit='s',utc=True)
    assert stamp.is_unique and (stamp==pd.to_datetime(releases.released_at_utc,utc=True)).all()
    code=pd.Series(releases.category.to_numpy(),index=stamp.dt.floor('h'))
    assert code.index.is_unique
    events=code.reindex(d.index)
    quotes=pd.concat([q.loc['2024-01-01':],archive,ext]).loc[:'2026-12-04']
    assert quotes.index.is_unique and quotes.index.is_monotonic_increasing
    all_hours=full_hours(quotes)
    ny=all_hours.index.tz_convert('America/New_York')
    all_hours=all_hours[ny.dayofweek<5]
    ny=all_hours.index.tz_convert('America/New_York')
    schedule=code.reindex(all_hours.index)
    near=np.array([t in code.index or t-H in code.index or t+H in code.index for t in d.index])
    market={}
    for k in ('cpi','empsit','fomc'):
        group=schedule.eq(k)
        subset=all_hours[group]
        hours=set(ny.hour[group])
        assert len(hours)==1
        controls=all_hours[schedule.isna()&np.isin(ny.hour,list(hours))]
        assert len(controls)>100
        market[k]=dict(hours=len(subset),eligible=int(events.eq(k).sum()),controlHours=len(controls),median=round(float(subset.absMove.median()),5),
                typical=round(float(controls.absMove.median()),5),up=int((subset.y>0).sum()),
                above1=int((subset.absMove>=1).sum()))
    blocks={}
    for name,group in [('release',events.notna()),('without',events.isna()),('withoutAdjacent',~near)]:
        section=d[group]
        blocks[name]=dict(hours=len(section),**{k:count(section,k) for k in ['base','trained','duo','joint','blend','symmetric']})
    # Forward error analysis by calendar year and model confidence, not a forecast feature.
    years={str(y):{k:count(v,k) for k in ('base','trained','duo','joint','blend','symmetric')} for y,v in d.groupby(d.index.year)}
    buckets={}
    for k,prob in [('base','primary'),('trained','technical')]:
        conf=d[prob].sub(.5).abs().add(.5)
        buckets[k]=[dict(low=a,high=b,**count(d[(conf>=a)&(conf<b)],k))
                    for a,b in [(0.5,.525),(.525,.55),(.55,.6),(.6,1.001)]]
    out=dict(hours=len(d),fusion=fusion,profiles=reports,events=market,blocks=blocks,years=years,buckets=buckets)
    print('EVIDENCE',json.dumps(out,separators=(',',':'),allow_nan=False))

if __name__=='__main__':main()
