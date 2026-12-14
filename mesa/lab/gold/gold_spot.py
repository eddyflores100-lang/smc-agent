"""Research-only XAU/USD H1 evaluator; no broker connection or orders."""
import argparse,csv,json,lzma,math,struct,datetime as dt
from pathlib import Path
import numpy as np
from sklearn.ensemble import HistGradientBoostingClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

def read_bi5(folder):
    sides={'BID':{},'ASK':{}}
    for p in Path(folder).glob('????-??-???.bi5'):
        y,m,s=p.stem.split('-')
        if s not in sides:continue
        origin=int(dt.datetime(int(y),int(m),1,tzinfo=dt.timezone.utc).timestamp())
        for offset,op,cl,lo,hi,v in struct.iter_unpack('>5If',lzma.decompress(p.read_bytes())):
            if offset%3600 or offset>=31*86400 or not (0<lo<=min(op,cl)<=max(op,cl)<=hi) or v<=0:continue
            sides[s][origin+offset]=(op/100,cl/100)
    return [(t,*sides['BID'][t],*sides['ASK'][t]) for t in sorted(sides['ASK'].keys() & sides['BID'].keys())]

def read_csv(path):
    keys=['timestamp','bid_open','bid_close','ask_open','ask_close']
    with open(path,newline='') as f:
        d=csv.DictReader(f)
        if not set(keys)<=set(d.fieldnames or []):raise ValueError('Expected '+','.join(keys))
        return [tuple(float(r[k]) for k in keys) for r in d]

def examples(rows):
    if not rows:raise ValueError('No paired, valid XAU/USD bid/ask bars.')
    a=np.array(rows,dtype=float)
    a=a[np.argsort(a[:,0])]
    if np.any(np.diff(a[:,0])<=0):raise ValueError('Duplicate timestamps.')
    ok=np.isfinite(a).all(axis=1)&(a[:,0]%3600==0)&(a[:,1:]>0).all(axis=1)&(a[:,3]>a[:,1])&(a[:,4]>a[:,2])
    a=a[ok]
    t,ob,cb,oa,ca=a.T; mid=(cb+ca)/2; op=(ob+oa)/2
    ret=np.diff(np.log(mid),prepend=np.log(mid[0]))
    valid=np.flatnonzero(np.diff(t)==3600)
    idx=valid[valid>=24]
    if len(idx)<1400:raise ValueError(f'Only {len(idx)} usable pairs; need 1,400 minimum.')
    def fe(i):
        h=(t[i]/3600)%24; v=max(1e-6,float(np.std(ret[i-5:i+1])))
        return [ret[i]/v,ret[i-2:i+1].sum()/v,ret[i-5:i+1].sum()/v,
                math.log(v),float(np.std(ret[i-23:i+1])),
                (ca[i]-cb[i])/mid[i],math.sin(h*math.pi/12),math.cos(h*math.pi/12),float(t[i]-t[i-6]==21600)]
    j=idx+1; y=(mid[j]>op[j]).astype(int)
    # Signal uses the completed previous bar. Execution is at next bar's open
    # and close, at the observed bid/ask. No overlapping one-hour positions.
    return np.array([fe(i) for i in idx]),y,(cb[j]-oa[j])/op[j]*1e4,(ob[j]-ca[j])/op[j]*1e4,t[j]

def wilson(k,n):
    if not n:return None
    q=k/n;z=1.96;a=z*z/n
    center=(q+a/2)/(1+a);half=z*math.sqrt((q*(1-q)+a/4)/n)/(1+a)
    return [round(max(0,center-half)*100,2),round(min(1,center+half)*100,2)]

def metrics(score,y,long,short,cut,slip):
    trade=np.abs(score-.5)>=cut-1e-12
    s=int(trade.sum())
    hit=(score>.5)==y; k=int(hit[trade].sum())
    pnl=np.where(trade,np.where(score>.5,long,short)-slip,0.)
    curve=np.r_[0.,np.cumsum(pnl)]
    return dict(cases=len(y),signals=s,coverage_pct=round(100*s/len(y),2),direction_accuracy_pct=round(100*hit.mean(),2),
                selected_accuracy_pct=round(100*k/s,2) if s else None,selected_wilson_95_pct=wilson(k,s),
                profitable_after_costs_pct=round(100*(pnl[trade]>0).mean(),2) if s else None,
                net_bps=round(float(pnl.sum()),2),max_drawdown_bps=round(float(max(np.maximum.accumulate(curve)-curve)),2))

def run(rows,slip=1.0):
    X,y,L,S,T=examples(rows); n=len(y); a=int(.6*n); b=int(.8*n)
    # Split by time with one bar left out at each boundary. Use validation data
    # for threshold selection only. Never adjust thresholds from the last block.
    train=slice(None,a-1); val=slice(a,b-1); test=slice(b,None)
    candidates={'logistic':make_pipeline(StandardScaler(),LogisticRegression(C=.2,max_iter=300)),
                'hist_gradient':HistGradientBoostingClassifier(max_iter=75,max_leaf_nodes=7,min_samples_leaf=70,l2_regularization=2,random_state=17)}
    report={}
    for name,m in candidates.items():
        m.fit(X[train],y[train]); pv=m.predict_proba(X[val])[:,1]; pt=m.predict_proba(X[test])[:,1]
        audit=[(cut,metrics(pv,y[val],L[val],S[val],cut,slip)) for cut in [0.0,.02,.04,.06,.08,.10,.12,.15]]
        viable=[(c,d) for c,d in audit if d['signals']>=100 and d['coverage_pct']>=5 and d['net_bps']>0]
        cut,best=max(viable,key=lambda x:x[1]['net_bps']) if viable else (1.0,None)
        report[name]={'validation_threshold':cut if best else None,'validation':best,
                      'holdout':metrics(pt,y[test],L[test],S[test],cut,slip)}
    for name,p in {'majority_direction':np.full(len(y[test]), float(y[train].mean()>.5)),
                   'previous_bar_direction':(X[test,0]>0).astype(float)}.items():
        report[name]={'holdout':metrics(p,y[test],L[test],S[test],0,slip)}
    return dict(instrument='XAU/USD',horizon='H1',split=dict(train=a-1,validation=b-a-1,holdout=n-b),holdout_utc=[dt.datetime.fromtimestamp(t,dt.timezone.utc).isoformat() for t in [T[b],T[-1]]],extra_round_trip_bps=slip,models=report)

def main():
    p=argparse.ArgumentParser(description=__doc__);g=p.add_mutually_exclusive_group(required=True)
    g.add_argument('--bi5-dir');g.add_argument('--csv');p.add_argument('--slip-bps',type=float,default=1)
    args=p.parse_args()
    if args.slip_bps<0:p.error('Costs cannot be negative')
    print(json.dumps(run(read_csv(args.csv) if args.csv else read_bi5(args.bi5_dir),args.slip_bps),indent=2))
if __name__=='__main__':main()
