"""Forward-only daily or non-overlapping 4h estimates. All model choices precede scoring."""
import numpy as np
import pandas as pd
from scipy.special import expit,logit
from aeon.transformations.collection.convolution_based import MiniRocket
from catboost import CatBoostClassifier
from sklearn.ensemble import ExtraTreesClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.neighbors import KNeighborsClassifier
from river.drift import ADWIN

NAMES=['CatBoost','MiniRocket','ExtraTrees','Logit','KNN','Prior']
TEST=pd.Timestamp('2024-01-01')
END=pd.Timestamp('2026-10-01')
SEED=427

def windows(p,n=32):
    r=np.diff(np.log(p.to_numpy()),prepend=np.nan)
    out=np.lib.stride_tricks.sliding_window_view(np.pad(r,(n-1,0),constant_values=0),n).copy()
    out=np.nan_to_num(out)
    return (out/np.maximum(1.e-7,out.std(axis=1,keepdims=True))).clip(-6,6).astype('float32')[:,None,:]

def fit_predict(X,Z,move,tr,ts):
    """Quarterly refits. Training is purged against the first forecast origin."""
    y=(move[tr]>0).astype(int)
    n=len(tr)
    assert n>=350 and len(np.unique(y))==2
    a,b=X[tr],X[ts]
    cat=CatBoostClassifier(iterations=85,depth=4,learning_rate=.035,l2_leaf_reg=8,
        random_seed=SEED,verbose=False,allow_writing_files=False,thread_count=1)
    c=cat.fit(a,y).predict_proba(b)[:,1]
    # Fit MiniRocket's thresholds on training sequences only.
    rocket=MiniRocket(n_kernels=336,n_jobs=1,random_state=SEED)
    ra=rocket.fit_transform(Z[tr])
    rb=rocket.transform(Z[ts])
    kernel=make_pipeline(StandardScaler(),LogisticRegression(C=.0007,max_iter=200))
    r=kernel.fit(ra,y).predict_proba(rb)[:,1]
    forest=ExtraTreesClassifier(n_estimators=60,max_depth=6,min_samples_leaf=45,
                                random_state=SEED,n_jobs=1,max_features=.45)
    f=forest.fit(a,y).predict_proba(b)[:,1]
    mean=StandardScaler().fit(a)
    u=mean.transform(a).clip(-4,4)
    v=mean.transform(b).clip(-4,4)
    l=LogisticRegression(C=.001,max_iter=150).fit(u,y).predict_proba(v)[:,1]
    near=KNeighborsClassifier(n_neighbors=123,algorithm='brute',n_jobs=1)
    k=near.fit(u,y).predict_proba(v)[:,1]
    prior=np.repeat((y.sum()+25)/(n+50),len(ts))
    return np.column_stack([c,r,f,l,k,prior]).clip(.05,.95)

def panel(p,x,end,move,valid,h4=False):
    n=len(p)
    assert x.index.equals(p.index) and p.index.is_unique and p.index.is_monotonic_increasing
    assert (p>0).all() and np.isfinite(x.values).all()
    X=x.to_numpy(dtype=float)
    Z=windows(p)
    meta=pd.DataFrame(index=p.index)
    meta['end']=end
    meta['move']=move
    meta['valid']=valid
    meta['base']=p
    meta['vol']=p.pct_change(fill_method=None).rolling(20).std()*1e4
    meta['fast']=meta.vol>meta.vol.shift(1).rolling(126,min_periods=30).median()
    meta['i']=np.arange(n)
    probabilities=np.full((n,len(NAMES)),np.nan)
    period=p.index.to_period('Q')
    for q in period.unique():
        if q.year<2020:continue
        ts=np.flatnonzero(period==q)
        cutoff=p.index[ts[0]]
        tr=np.flatnonzero((meta.end<cutoff)&meta.valid&(meta.i>=64)&(meta.move!=0))[-(6000 if h4 else 3200):]
        assert len(tr)>=350 and meta.end.iloc[tr].max()<cutoff
        probabilities[ts]=fit_predict(X,Z,move,tr,ts)
    meta[NAMES]=probabilities
    return meta[meta.CatBoost.notna()].copy()

def combine(meta):
    """Regime-conditioned Brier weights + logistic stacking of prior out-of-fold predictions."""
    A=meta[NAMES].to_numpy()
    regime=meta.fast.to_numpy().astype(int)
    y=(meta.move.to_numpy()>0).astype(float)
    valid=meta.valid.to_numpy()&(meta.move.to_numpy()!=0)
    # The running state is changed only after a target exists.
    losses=np.zeros((3,len(NAMES)))
    detector=ADWIN(delta=.002)
    events=0
    stacker=None
    cache=None
    logits=logit(A)
    design=np.column_stack((logits,regime[:,None]*logits))
    probs=[]
    log=[]
    next_update=0
    for i,t in enumerate(meta.index):
        if i>0:
            k=i-1
            if valid[k]:
                assert meta.end.iloc[k]<=t
                loss=(y[k]-A[k])**2-.25
                losses[0]=.997*losses[0]+loss
                g=1+regime[k]
                losses[g]=.994*losses[g]+loss
                detector.update(float((y[k]-probs[-1])**2))
                if detector.drift_detected:
                    events+=1
                    losses*=.2
                    stacker=None
                    next_update=i
        if i>=next_update:
            prev=np.flatnonzero(valid[:i])[-1500:]
            if len(prev)>=210 and len(np.unique(y[prev]))>1:
                assert meta.end.iloc[prev].max()<=t
                stacker=LogisticRegression(C=.3,max_iter=120).fit(design[prev],y[prev])
                cache=(stacker.coef_[0],stacker.intercept_[0])
            next_update=i+42
        score=.60*losses[0]+.4*losses[1+regime[i]]
        w=np.exp(np.clip(-1.5*(score-score.min()),-12,0))
        w=.88*w/w.sum()+.12/len(w)
        pooled=w@A[i]
        top=expit(cache[0]@design[i]+cache[1]) if stacker is not None else pooled
        p=.55*pooled+.45*top
        probs.append(p)
        agree=int(np.sum((A[i]>.5)==(p>.5)))
        log.append([p,pooled,top,agree,events,*w])
    z=meta.copy()
    z[['p','pool','stack','agreement','drifts',*['w'+k for k in NAMES]]]=np.asarray(log)
    # Estimate a typical return from previous observations only, with explicit neutral shrinkage.
    hist=z['move'].where(z.valid).shift().abs().rolling(252,min_periods=40).median()
    z['estimate']=(z.p-.5)*2*hist
    return z

def choose(z):
    cal=z[(z.end<TEST)&(z.end>=pd.Timestamp('2021-01-01'))&z.valid&(z.move!=0)]
    assert len(cal)>400 and cal.end.max()<TEST
    # One predeclared rule for every series. No optimizing on 2024+ outcomes.
    threshold=max(.025,float((cal.p-.5).abs().quantile(.80)))
    z=z.copy()
    z['selected']=((z.p-.5).abs()>=threshold)&(z.agreement>=5)
    return z,threshold
