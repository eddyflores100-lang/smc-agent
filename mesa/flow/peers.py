"""Prospective inputs only. The 2026 comparison is exploratory and does not change the live strategy."""
import json
import numpy as np
from sklearn.ensemble import HistGradientBoostingClassifier

def compare(series,stamp):
    # Intersect *predictors* at t. A missing future bar in another symbol must not veto a decision.
    stamps=sorted(set.intersection(*(set(a[:,0]) for a in series.values())))
    t=np.asarray(stamps,dtype=np.int64)
    assert t.size>30000 and np.all(np.diff(t)>0)
    positions={key:np.searchsorted(a[:,0],t) for key,a in series.items()}
    assert all(np.array_equal(series[k][ix,0],t) for k,ix in positions.items())
    features={key:series[key][ix,2:] for key,ix in positions.items()}
    rows={}
    for key,a in series.items():
        ix=positions[key]
        nxt=np.minimum(ix+1,len(a)-1)
        ok=(a[nxt,0]==t+3600)&(a[nxt,1]!=a[ix,1])
        y=a[nxt,1]>a[ix,1]
        train=ok&(t+3600<stamp(2025))
        cal=ok&(t>=stamp(2025))&(t+3600<stamp(2026))
        test=ok&(t>=stamp(2026))&(t+3600<stamp(2026,12))
        dec=ok&(t>=stamp(2026,12))&(t+3600<stamp(2026,12)+18*86400)
        assert min(train.sum(),cal.sum(),test.sum())>3000 and dec.sum()>350
        assert t[train].max()+3600<t[cal].min() and t[cal].max()+3600<t[test].min() and t[test].max()+3600<t[dec].min()
        own=features[key]
        # One and four hour returns, range, location, imbalance and relative volume.
        cols=[0,2,5,6,10,11,13]
        peers=np.stack([x[:,cols] for k,x in features.items() if k!=key])
        center=np.median(peers,axis=0)
        breadth=(peers[:,:,0]>0).mean(axis=0)
        combined=np.column_stack([own,center,own[:,cols]-center,np.std(peers,axis=0),breadth])
        def fit(x):
            model=HistGradientBoostingClassifier(max_iter=70,learning_rate=.055,max_leaf_nodes=7,
                min_samples_leaf=200,l2_regularization=10,early_stopping=False,random_state=42)
            model.fit(x[train],y[train])
            return model.predict_proba(x)[:,1]
        own_p=fit(own)
        peer_p=fit(combined)
        # Fix selection once using 2025. Both models are scored on the same rows.
        cutoff=np.quantile(np.abs(peer_p[cal]-.5),.90)
        chosen=np.abs(peer_p-.5)>=cutoff
        def score(mask):
            sel=mask&chosen
            h=(peer_p>=.5)==y
            b=(own_p>=.5)==y
            return {k:int(v.sum()) for k,v in dict(hours=mask,n=sel,hits=sel&h,alone=sel&b,up=sel&y,
                changed=sel&(h!=b),allHits=mask&h,allAlone=mask&b).items()}
        rows[key]={name:score(section) for name,section in [('total',test),('weekend',test&np.isin((t//86400+3)%7,[5,6])),('december',dec)]}
        print('PEERS',key,json.dumps(rows[key],separators=(',',':')),flush=True)
    for period in ['total','weekend','december']:
        values=[r[period] for r in rows.values()]
        print('COMBINED',period,json.dumps({k:sum(v[k] for v in values) for k in values[0]}),flush=True)
