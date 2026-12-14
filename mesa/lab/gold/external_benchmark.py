"""Read-only bid/ask benchmark, with an independent deterministic acceptance gate."""
import argparse,datetime as dt,json
import numpy as np
from sklearn.ensemble import HistGradientBoostingClassifier
from gold_spot import examples,read_csv,metrics
from gold_transformer import tensors,iso

def features(rows,T):
    z,_=tensors(rows,T)
    z=z.reshape(-1,24,9)
    return np.column_stack([z[:,-k:].mean(axis=1) for k in (1,4,12,24)])

def audit(scores,y,L,S,T,cut,cost):
    m=metrics(scores,y,L,S,cut,cost)
    active=np.abs(scores-.5)>=cut-1e-12
    if not active.any():
        return dict(m,weekly_block_mean_net_bps_95=None,weeks=0,comparable_baseline_pct=None)
    signed=np.where(scores>.5,1,-1)
    pnl=np.where(signed>0,L,S)-cost
    weeks=(T.astype(np.int64)//86400+3)//7  # Monday UTC
    ids=np.unique(weeks[active])
    blocks=np.array([[np.sum(pnl[active&(weeks==i)]),np.sum(active&(weeks==i))] for i in ids])
    boot=None
    if len(ids)>=8:
        rng=np.random.default_rng(81)
        samples=blocks[rng.integers(0,len(ids),(2000,len(ids)))].sum(axis=1)
        boot=np.quantile(samples[:,0]/samples[:,1],[.025,.975]).round(3).tolist()
    return dict(m,weekly_block_mean_net_bps_95=boot,weeks=len(ids))

def gate(report,baseline_acc):
    return (report['signals']>=100 and report['coverage_pct']>=5
          and report['net_bps']>0 and report['selected_accuracy_pct']>=70
          and report['selected_accuracy_pct']>baseline_acc
          and report['weekly_block_mean_net_bps_95'] is not None
          and report['weekly_block_mean_net_bps_95'][0]>0)

def run(rows,cutoff,extra):
    x,y,L,S,T=examples(rows)
    f=features(rows,T)
    b=int(np.searchsorted(T,cutoff)); a=int(.78*b)
    if a<1000 or len(T)-b<200: raise ValueError('Insufficient chronological coverage')
    tr=slice(None,a-1); val=slice(a,b-1); hold=slice(b,None)
    # XAUBot-inspired, reimplemented: multiple lookback scales and 3 outcomes.
    # No third-party models, pickles, MT5 code, order or credential handling.
    lab=np.where(L>extra,2,np.where(S>extra,0,1))
    model=HistGradientBoostingClassifier(random_state=41,max_iter=90,max_leaf_nodes=7,
        learning_rate=.06,min_samples_leaf=90,l2_regularization=2).fit(f[tr],lab[tr])
    if model.classes_.tolist()!=[0,1,2]:raise ValueError('Missing training class')
    p=model.predict_proba(f)
    score=.5+(p[:,2]-p[:,0])/2
    cc=[(c,audit(score[val],y[val],L[val],S[val],T[val],c,extra)) for c in (.02,.04,.06,.08,.10,.12,.15)]
    viable=[(c,m) for c,m in cc if m['signals']>=100 and m['coverage_pct']>=5 and m['net_bps']>0]
    cut,vm=max(viable,key=lambda pair:pair[1]['net_bps']) if viable else (1.,None)
    ref=float(y[tr].mean()>.5)
    full=metrics(np.full(len(T[hold]),ref),y[hold],L[hold],S[hold],0,extra)
    out=audit(score[hold],y[hold],L[hold],S[hold],T[hold],cut,extra)
    chosen=np.abs(score[hold]-.5)>=cut-1e-12
    base=round(float(np.mean(y[hold][chosen]==ref)*100),2) if chosen.any() else None
    # This historical period was previously inspected for other models.
    # Passing would not approve deployment or count as prospective evidence.
    return dict(mode='historical exploratory simulation',order_execution=False,
          train=a-1,threshold_validation=b-a-1,holdout=len(T)-b,holdout_utc=[iso(T[b]),iso(T[-1])],
          round_trip_extra_bps=extra,threshold=cut if vm else None,validation=vm,test=out,
          baseline_all=full,baseline_same_signals_pct=base,
          passes_numeric_gate=bool(base is not None and gate(out,base)),
          eligible_for_deployment=False)

if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('--csv',required=True)
    p.add_argument('--cutoff',default='2026-10-01');p.add_argument('--extra-bps',type=float,default=1.)
    x=p.parse_args()
    if not np.isfinite(x.extra_bps) or x.extra_bps<0:p.error('Invalid cost')
    z=dt.datetime.fromisoformat(x.cutoff).replace(tzinfo=dt.timezone.utc).timestamp()
    print(json.dumps(run(read_csv(x.csv),z,x.extra_bps),indent=2))
