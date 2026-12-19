"""Classify real, paired XAU/USD quotes. Does not construct fills or account returns."""
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
import json
import sys
import numpy as np
import pandas as pd
from sklearn.ensemble import GradientBoostingClassifier
from sklearn.neural_network import MLPClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.preprocessing import StandardScaler
from factors import daily, OUT
base=Path(__file__).resolve().parents[1]
sys.path[:0]=[str(base/'spot'),str(base/'review')]
from research import minute_side, REV
import weekly

OFFSETS = [0,5,10,15,20,25,30,35,40,45,50,55,60,120,180,240,1440]
NY='America/New_York'
H=pd.Timedelta(hours=1)
SEED=55101


def sample(q):
    q=q[(q.bid>0)&(q.ask>q.bid)&(q.ask/q.bid<1.01)].copy()
    q=q.loc[q.index.minute%5==4].copy()
    q.index+=pd.Timedelta(minutes=1)
    return q


def month(key):
    return sample(pd.concat([minute_side(*key,side) for side in ('bid','ask')],axis=1,join='inner'))


def observations(q,macro):
    assert q.index.is_unique and q.index.is_monotonic_increasing
    ny=q.index.tz_convert(NY)
    mid=q.mean(axis=1)
    idx=q.index[(ny.minute==0)&(ny.hour<16)&(ny.dayofweek<5)]
    p=pd.DataFrame({k:mid.reindex(idx-pd.Timedelta(minutes=k)).values for k in OFFSETS},index=idx)
    p=p.dropna(subset=OFFSETS[:-1])
    p=p[p[OFFSETS[:13]].nunique(axis=1)>=7]
    diff=(q.ask-q.bid).reindex(p.index)/p[0]*10000
    p=p[diff<=4]
    now=p.index.tz_convert(NY)
    x=pd.DataFrame(index=p.index)
    for n in (5,15,30,60,120,240,1440):
        x['r'+str(n)]=(p[0]/p[n]-1).fillna(0)*1e4
    x['dayAvailable']=p[1440].notna().astype(int)
    levels=p[OFFSETS[:13]]
    delta=-levels.diff(axis=1).iloc[:,1:].div(p[0],axis=0)*1e4
    x['vol']=np.sqrt((delta**2).mean(axis=1))
    x['bias']=np.sign(delta).mean(axis=1)
    x['shock']=delta.abs().max(axis=1)/x.vol.clip(lower=.01)
    x['trend']=x.r60/(x.vol.clip(lower=.01)*np.sqrt(12))
    x['range']=(levels.max(axis=1)-levels.min(axis=1))/p[0]*1e4
    x['position']=(p[0]-levels.min(axis=1))/(levels.max(axis=1)-levels.min(axis=1))
    pre=levels.iloc[:,3:]
    x['rejection']=((levels.iloc[:,1:3].max(axis=1)>pre.max(axis=1))&(p[0]<pre.max(axis=1))).astype(int)
    x['reclaim']=((levels.iloc[:,1:3].min(axis=1)<pre.min(axis=1))&(p[0]>pre.min(axis=1))).astype(int)
    x['swing']=(p[0]-p[120]-(p[120]-p[240]))/p[0]*1e4
    x['sin']=np.sin(now.hour*np.pi/12)
    x['cos']=np.cos(now.hour*np.pi/12)
    x['weekday']=now.dayofweek
    for k in range(16):
        x['hour'+str(k)]=(now.hour==k).astype(int)
    z=macro.reindex(p.index.tz_localize(None).normalize())
    z.index=p.index
    x=x.join(z)
    d=pd.DataFrame(dict(hour=now.hour,session=np.where(now.hour<3,0,np.where(now.hour<8,1,2)),
                        target=mid.reindex(p.index+H).values,origin=p[0]),index=p.index)
    d['sign']=np.sign(d.target-d.origin)
    valid=d.sign.notna()&(d.sign!=0)
    assert np.isfinite(x.values).all()
    return x.loc[valid],d.loc[valid],p.loc[valid]


def lin(z,y,c=.001):
    m=LogisticRegression(C=c,random_state=SEED,max_iter=400).fit(z,y)
    return m, [*m.coef_[0],float(m.intercept_[0])]


def scaler(x,learn):
    s=StandardScaler().fit(x[learn])
    return np.clip(s.transform(x),-4,4),[s.mean_.tolist(),s.scale_.tolist()]


def train(x,d,macro):
    # Each stage only sees labels ending strictly before the next stage.
    year=(x.index+H).year
    learn=year<=2020
    meta=(x.index.year>=2021)&(year<=2022)
    cal=(x.index.year==2023)&(year==2023)
    assert min(learn.sum(),meta.sum(),cal.sum())>2500
    z,scale=scaler(x,learn)
    y=(d.sign>0).to_numpy()
    main,global_w=lin(z[learn],y[learn])
    votes=[main.predict_proba(z)[:,1]]
    sessions=[]
    specialist=np.zeros(len(x))
    ncore=len(x.columns)-len(macro.columns)
    for k in range(3):
        group=(d.session==k).to_numpy()
        sel=group&learn
        clf,coef=lin(z[sel,:ncore],y[sel])
        sessions.append(coef)
        specialist[group]=clf.predict_proba(z[group,:ncore])[:,1]
    votes.append(specialist)
    net=MLPClassifier(hidden_layer_sizes=(10,),activation='tanh',alpha=6,batch_size=256,
                      solver='adam',learning_rate_init=.003,max_iter=90,random_state=SEED)
    net.fit(z[learn],y[learn])
    votes.append(net.predict_proba(z)[:,1])
    dense=[a.tolist() for a in [net.coefs_[0],net.intercepts_[0],net.coefs_[1].ravel(),net.intercepts_[1]]]
    gb=GradientBoostingClassifier(n_estimators=55,learning_rate=.065,max_depth=2,
                                   min_samples_leaf=280,random_state=SEED).fit(z[learn],y[learn])
    votes.append(gb.predict_proba(z)[:,1])
    trees=[]
    for e in gb.estimators_[:,0]:
        t=e.tree_
        trees.append([[int(t.feature[j]),t.threshold[j],int(t.children_left[j]),int(t.children_right[j]),
                       gb.learning_rate*t.value[j,0,0]] for j in range(t.node_count)])
    prior=float(gb.init_.class_prior_[1])
    tree=[float(np.log(prior/(1-prior))),trees]
    probs=np.stack(votes,axis=1)
    blend=probs.mean(axis=1)
    direction=np.where(blend>=.5,1,-1)
    # Learn whether the initial ensemble will fail from held-out predictions.
    cols=['r15','r60','r240','vol','shock','position','sin','cos','VIXHigh','GPRHigh']
    design=np.column_stack([abs(blend-.5),probs.std(axis=1),direction,abs(probs-.5),
                            x[cols],direction[:,None]*x[['r15','r60','r240']].values])
    u,quality_scale=scaler(design,meta)
    correct=direction==d.sign.to_numpy()
    quality,quality_w=lin(u[meta],correct[meta],.003)
    score=quality.predict_proba(u)[:,1]
    cutoff=max(.5,float(np.quantile(score[cal],.90)))
    print('partitions',learn.sum(),meta.sum(),cal.sum(),'cutoff',cutoff)
    model=dict(version='spot-h1-v1',revision=REV,columns=x.columns.tolist(),offsets=OFFSETS,
               core=ncore,scale=scale,linear=global_w,sessions=sessions,dense=dense,tree=tree,
               qualityCols=cols,qualityScale=quality_scale,quality=quality_w,cutoff=cutoff)
    return model,probs,direction,score


def report(d,probs,direction,score,cutoff,mask):
    def stats(sel):
        n=int(sel.sum())
        if n==0:return dict(n=0)
        s=d.sign.to_numpy()[sel]
        return dict(n=n,hits=int((direction[sel]==s).sum()),up=int((s>0).sum()),
                    callsUp=int((direction[sel]>0).sum()),expertHits=[int((np.where(p>=.5,1,-1)==s).sum()) for p in probs[sel].T])
    return dict(total=stats(mask),accepted=stats(mask&(score>=cutoff)))


def run():
    macro=daily()
    keys=[(y,m) for y in range(2011,2027) for m in range(1,13) if (y,m)<=(2026,9)]
    data=[]
    with ThreadPoolExecutor(5) as pool:
        for i,q in enumerate(pool.map(month,keys)):
            data.append(q)
            if i%24==0: print('archive through',keys[i],flush=True)
    extra=pd.concat([sample(weekly.week(n)) for n in range(44,50)]).loc['2026-11-01':'2026-12-04']
    q=pd.concat([*data,extra])
    x,d,p=observations(q,macro)
    cut=pd.Timestamp('2024-04-11 16:00',tz='UTC')
    before=observations(q[q.index<=cut+H],macro)[0]
    pd.testing.assert_frame_equal(x.loc[:cut],before.loc[:cut])
    m,votes,side,score=train(x,d,macro)
    periods={'archive':(x.index.year>=2024)&(x.index<'2026-10-01'),'extra':x.index>='2026-11-01'}
    check={}
    for name,mask in periods.items():
        res=report(d,votes,side,score,m['cutoff'],mask)
        print(name,json.dumps(res),flush=True)
        check[name]=res
    m['study']=check
    # Real observations and Python outputs for cross-runtime checks, separate from production.
    examples=[]
    for i in [np.flatnonzero((d.session==j)&(x.index.year==2026))[35] for j in range(3)]+[np.flatnonzero(score>=m['cutoff'])[-1]]:
        examples.append(dict(slot=int(x.index[i].timestamp()),prices=[float(a) if pd.notna(a) else None for a in p.iloc[i]],
                             macro=x.iloc[i,m['core']:].tolist(),votes=votes[i].tolist(),score=score[i],side=int(side[i])))
    for name,obj in [('model',m),('references',examples)]:
        (OUT/(name+'.json')).write_text(json.dumps(obj,separators=(',',':'),allow_nan=False))
    print('Proof',len(q),'paired observations',x.index.min(),x.index.max())

if __name__=='__main__':run()
