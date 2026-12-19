"""Hourly research lane. Three event specialists and a strictly later meta-label model."""
import numpy as np
from sklearn.linear_model import LogisticRegression


def variables(x, fee):
    sigma = np.exp(np.arctanh(x[:,6].clip(-.999,.999))-6)*1e4
    cost = np.minimum(4,fee/np.maximum(.01,sigma))
    trend = (np.abs(x[:,2])>=1.1) & (x[:,1]*x[:,2]>0)
    shock = (np.abs(x[:,0])>=2.2) | (x[:,5]>=.65)
    regime = np.where(shock,2,np.where(trend,1,0))
    z = np.column_stack([x,np.abs(x[:,0]),np.abs(x[:,2]),x[:,1]*x[:,5],
                         x[:,0]*x[:,7],x[:,0]*x[:,8],cost,trend,shock])
    return z,regime,np.maximum(fee,.35*sigma)


def fit_head(x,y,ix):
    # A degenerate target (e.g. very high fees) cannot win by emitting an extreme guess.
    if len(np.unique(y[ix]))==1:
        return [[0.]*x.shape[1],float(np.log((y[ix].sum()+1)/(len(ix)-y[ix].sum()+1)))]
    fit=LogisticRegression(C=.012,max_iter=200).fit(x[ix],y[ix])
    return [fit.coef_[0].tolist(),float(fit.intercept_[0])]


def probability(z,params):
    return 1/(1+np.exp(-np.clip(z@params[0]+params[1],-28,28)))


def score(bp,side,gate,fee):
    d=bp!=0
    a=(side>0)==(bp>0)
    b=gate&d
    net=bp[gate]*side[gate]-fee
    return dict(n=int(d.sum()),hits=int((d&a).sum()),up=int((d&(bp>0)).sum()),
        upPred=int((d&(side>0)).sum()),upHit=int((d&(side>0)&a).sum()),
        downHit=int((d&(side<0)&a).sum()),signals=int(b.sum()),correct=int((b&a).sum()),
        positive=int((net>0).sum()),trades=len(net),sideUp=int((b&(side>0)).sum()),
        selectedUp=int((b&(bp>0)).sum()),meanBP=float(net.mean()) if len(net) else None)


def fit_specialists(x,returns,times,n,fee):
    bp=1e4*returns
    z,regime,band=variables(x,fee)
    split=int(n*.72)
    early=np.flatnonzero(times+3600<times[split])
    cal=np.flatnonzero((times>=times[split]) & (times+3600<times[n]))
    assert len(early)>240 and len(cal)>75 and times[early[-1]]+3600<times[cal[0]]
    assert times[cal[-1]]+3600<times[n]
    targets=(bp>band,bp < -band,np.abs(bp)<=band)
    heads=[fit_head(z,y,early) for y in targets]
    probs=np.column_stack([probability(z,h) for h in heads])
    probs/=probs.sum(axis=1,keepdims=True)
    up,down,flat=probs.T
    side=np.where(up>down,1,-1)
    meta_x=np.column_stack((np.abs(up-down),flat,side,z[:,10],z[:,11],z[:,15],z[:,16],z[:,17],
                            side*x[:,0],side*x[:,2],x[:,7],x[:,8]))
    meta=fit_head(meta_x,side*bp>fee,cal)
    quality=probability(meta_x,meta)
    cutoff=max(.40,float(np.quantile(quality[cal],.80)))
    gate=(quality>=cutoff)&(flat<np.maximum(up,down))&(regime!=2)
    scores=score(bp[n:],side[n:],gate[n:],fee)
    scores["sideways"]=int((flat[n:]>=np.maximum(up[n:],down[n:])).sum())
    scores["tripleHits"]=int((np.argmax(probs[n:],axis=1)==np.argmax(np.column_stack(targets)[n:],axis=1)).sum())
    scores["rows"]=len(bp)-n
    obj=dict(v=1,heads=heads,meta=meta,cutoff=cutoff,summary=scores,
             fit=len(early),cal=len(cal))
    probes=np.column_stack([probs,quality,regime,band,gate])[n:]
    return obj,probes
