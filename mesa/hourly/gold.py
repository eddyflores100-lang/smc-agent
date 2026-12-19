"""Independent H1 study: train directional experts, then learn when their consensus fails."""
import os,sys,json,time,hashlib
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
import pandas as pd
import numpy as np
from catboost import CatBoostClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.ensemble import ExtraTreesClassifier
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'spot'))
from research import minute_side
NY='America/New_York'
START=pd.Timestamp('2024-01-01')
STOP=pd.Timestamp('2026-10-01')
SEED=202311
H=pd.Timedelta(hours=1)
OUT=Path('output')
OUT.mkdir(exist_ok=True)
def study_month(key):
    y,m=key
    ab=pd.concat([minute_side(y,m,k) for k in ['bid','ask']],axis=1,join='inner').dropna()
    return quote_features(ab)

def quote_features(ab):
    if not ab.index.is_unique or not ab.index.is_monotonic_increasing:
        raise ValueError("Invalid minute order")
    ab=ab[(ab.ask>=ab.bid)&(ab.bid>0)&(ab.ask/ab.bid<1.01)].copy()
    mid=(ab.ask+ab.bid)/2
    spr=(ab.ask-ab.bid)/mid*10000
    ny=mid.index.tz_convert(NY)
    ix=mid.index[(ny.minute==0)&(ny.dayofweek<5)&(ny.hour<=15)]
    def at(series):return series.reindex(ix)
    r=mid.pct_change(fill_method=None)*1e4
    f=pd.DataFrame(index=ix)
    for n in (5,15,60,180):
        top=at(mid.rolling(n).max())
        bottom=at(mid.rolling(n).min())
        width=(top-bottom).clip(lower=.0001)
        f['range'+str(n)]=width/at(mid)*1e4
        f['pos'+str(n)]=(at(mid)-bottom)/width
        f['move'+str(n)]=at(mid.pct_change(n,fill_method=None))*1e4
        f['vol'+str(n)]=at(r.rolling(n).std())
        f['pressure'+str(n)]=at(np.sign(r).rolling(n).mean())
        f['spread'+str(n)]=at(spr.rolling(n).mean())
    f['upSweep']=((at(mid.shift(1).rolling(15).max())>at(mid.shift(16).rolling(60).max()))&
        (at(mid)<at(mid.shift(16).rolling(60).max()))).astype(float)
    f['downSweep']=((at(mid.shift(1).rolling(15).min())<at(mid.shift(16).rolling(60).min()))&
        (at(mid)>at(mid.shift(16).rolling(60).min()))).astype(float)
    f['nonzero']=at(r.ne(0).rolling(60).sum())
    f['spread']=at(spr)
    f['volRatio']=f.vol15/f.vol180.clip(lower=.01)
    f['spreadRatio']=f.spread/f.spread180.clip(lower=.001)
    f['jump']=at(r.abs().rolling(60).max())/f.vol60.clip(lower=.01)
    f['hour']=ix.tz_convert(NY).hour
    f['weekday']=ix.tz_convert(NY).dayofweek
    f['london']=ix.tz_convert('Europe/London').hour
    f['quarter']=ix.tz_convert(NY).quarter
    for j in range(16):f['slot'+str(j)]=(f.hour==j).astype(float)
    ok=(at(mid.index.to_series().diff(180))==pd.Timedelta(minutes=180))&(f.nonzero>=20)&(f.spread>0)
    f=f[ok].dropna()
    ix=f.index
    # Future quotes are held in a separate table. They are never predictors.
    d=pd.DataFrame(index=ix)
    d['base']=at(mid)
    d['move']=(mid.reindex(ix+H).to_numpy()/d.base-1)*1e4
    d['long']=(ab.bid.reindex(ix+H).to_numpy()/ab.ask.reindex(ix+pd.Timedelta(minutes=1)).to_numpy()-1)*1e4-1
    d['short']=(1-ab.ask.reindex(ix+H).to_numpy()/ab.bid.reindex(ix+pd.Timedelta(minutes=1)).to_numpy())*1e4-1
    f.index=d.index=ix.tz_convert(NY).tz_localize(None)
    return f,d,len(mid)
def cat(depth=4,iters=70):
    return CatBoostClassifier(depth=depth,iterations=iters,learning_rate=.06,random_seed=SEED,
        l2_leaf_reg=12,verbose=False,thread_count=1,allow_writing_files=False)
def direction(x,d):
    assert x.index.equals(d.index) and x.index.is_unique and x.index.is_monotonic_increasing
    # A session prior plus a session-specific specialist, a global tree ensemble and a linear model.
    parts=[]
    for year in range(2017,2027):
        limit=pd.Timestamp(year=year,month=1,day=1)
        valid=d.move.notna() & d.move.ne(0)
        tr=valid&(x.index+H<limit)&(x.index>=pd.Timestamp(year=year-6,month=1,day=1))
        te=x.index.year==year
        a,b=x[tr],x[te]
        assert a.index.max()+H<b.index.min()
        y=(d.move[tr]>0).astype(int)
        slots=y.groupby(a.hour).agg(['sum','size'])
        models=pd.DataFrame(index=b.index)
        models['Session']=b.hour.map((slots['sum']+75)/(slots['size']+150))
        models['Logit']=make_pipeline(StandardScaler(),LogisticRegression(C=.0007,max_iter=120)).fit(a,y).predict_proba(b)[:,1]
        models['CatBoost']=cat().fit(a,y).predict_proba(b)[:,1]
        models['ExtraTrees']=ExtraTreesClassifier(n_estimators=70,max_depth=7,min_samples_leaf=90,
            n_jobs=1,random_state=SEED,max_features=.5).fit(a,y).predict_proba(b)[:,1]
        for start in [0,4,8,12]:
            k=a.hour.between(start,start+3)
            j=b.hour.between(start,start+3)
            models.loc[j,'specialist']=cat(3,50).fit(a[k],y[k]).predict_proba(b[j])[:,1]
        assert models.notna().all().all()
        parts.append(models)
    return pd.concat(parts)
def meta(x,d,models):
    # Fit the stack on earlier completed predictions; transform only later predictions.
    x=x.loc[models.index]
    d=d.loc[x.index].copy()
    mask=d.move.ne(0)&d.move.notna()
    y=d.move.gt(0).astype(int)
    meta_tr=mask&(x.index+H<pd.Timestamp('2020-01-01'))
    top=make_pipeline(StandardScaler(),LogisticRegression(C=.01,max_iter=150))
    top.fit(models[meta_tr],y[meta_tr])
    d['p']=.65*top.predict_proba(models)[:,1]+.35*models.mean(axis=1)
    d['estimate']=(2*d.p-1)*d.move.abs().shift(1).rolling(504,min_periods=400).median()
    d['correct']=(d.p>.5)==(y==1)
    r=x[['hour','weekday','volRatio','jump','nonzero','spreadRatio','spread','vol60','upSweep','downSweep']].copy()
    r['confidence']=(d.p-.5).abs()
    r['dispersion']=models.std(axis=1)
    r['agreement']=models.gt(.5).eq(d.p.gt(.5),axis=0).sum(axis=1)
    r['side']=(d.p>.5).astype(int)
    tr=mask&(r.index>=pd.Timestamp('2020-01-01'))&(r.index+H<pd.Timestamp('2023-01-01'))
    cal=mask&(r.index>=pd.Timestamp('2023-01-01'))&(r.index+H<START)
    # Predict correctness, not the size of the future return.
    gate=cat(3,45).fit(r[tr],d.correct[tr].astype(int))
    quality=gate.predict_proba(r)[:,1]
    edge=.5*(quality-.5)+.5*r.confidence
    threshold=max(.025,float(edge[cal].quantile(.90)))
    d['selected']=(edge>=threshold)&(r.agreement>=4)
    d['quality']=quality
    return d,threshold

def summary(t):
    z=t[t.move!=0]
    if not len(z):return dict(n=0,hits=0,rate=None,up=0)
    return dict(n=len(z),hits=int(z.correct.sum()),rate=float(z.correct.mean()),up=int((z.move>0).sum()),
        brier=float(((z.p-(z.move>0).astype(float))**2).mean()))
def price(z):
    assert np.isfinite(z[['base','estimate','move']].to_numpy()).all()
    return dict(mae=float(((z.estimate-z.move)*z.base/1e4).abs().mean()),
                same=float((z.move*z.base/1e4).abs().mean()))
def main():
    keys=[(y,m) for y in range(2010,2027) for m in range(1,13) if (y,m)<=(2026,9)]
    with ThreadPoolExecutor(5) as pool:parts=list(pool.map(study_month,keys))
    x=pd.concat([r[0] for r in parts])
    d=pd.concat([r[1] for r in parts])
    print('minutes, features',sum(a[2] for a in parts),x.shape)
    assert sum(a[2] for a in parts)==8771002
    models=direction(x,d)
    forecast,threshold=meta(x,d,models)
    # Perturb all future targets. Current and earlier classifications must remain the same.
    changed=d.copy()
    changed.loc[changed.index>=START,'move']*=-1
    rerun,other=meta(x,changed,models)
    assert np.array_equal(forecast.p,rerun.p) and np.array_equal(forecast.selected,rerun.selected) and other==threshold
    frame=forecast[(forecast.index>=START)&(forecast.index+H<STOP)]
    complete=frame.dropna(subset=['move','long','short'])
    test=complete[complete.move!=0]
    assert len(test)>8000
    sel=complete[complete.selected]
    net=np.where(sel.p>.5,sel.long,sel.short)
    mat=np.column_stack((test.correct.astype(float),test.correct.astype(float)-(test.move>0).astype(float)))
    rng=np.random.default_rng(923)
    # Circular block resampling, up to 16 hourly intervals per weekday.
    estimates=[]
    for _ in range(1500):
        i=rng.integers(len(test),size=(int(np.ceil(len(test)/320)),1))
        loc=((i+np.arange(320))%len(test)).ravel()[:len(test)]
        estimates.append(mat[loc].mean(axis=0))
    a,b=np.quantile(estimates,[.025,.975],axis=0).T
    out=dict(schema=1,name='SPOT1H',sha=os.environ.get('GITHUB_SHA'),made=int(time.time()),horizon='1h',
      first=str(complete.index.min().date()),last=str(complete.index.max().date()),rows=len(complete),
      all=summary(test),price=price(complete),flat=len(complete)-len(test),missing=len(frame)-len(complete),
      interval=a.tolist(),liftVsUp=b.tolist(),selected=summary(sel),threshold=threshold,
      over70=summary(test[(test.p-.5).abs()>=.2]),
      simulation=dict(n=len(net),win=int((net>0).sum()),sumBP=float(net.sum()),averageBP=float(net.mean()) if len(net) else None),
      annual={str(year):dict(count=len(g),all=summary(g),selected=summary(g[g.selected]),price=price(g)) for year,g in complete.groupby(complete.index.year)},
      experts={},traceHash=hashlib.sha256(complete[['p','estimate','move']].round(7).to_csv().encode()).hexdigest())
    for col in models:
        v=models.loc[test.index,col]
        out['experts'][col]=dict(hits=int(((v>.5)==(test.move>0)).sum()),brier=float(((v-(test.move>0).astype(float))**2).mean()))
    for k in ['mae','same']:
        assert np.isclose(sum(v['count']*v['price'][k] for v in out['annual'].values())/len(complete),out['price'][k])
    print('RESULT',out['all'],out['selected'],out['simulation'])
    (OUT/'SPOT1H.json').write_text(json.dumps(out,allow_nan=False,indent=2))
if __name__=='__main__':main()
