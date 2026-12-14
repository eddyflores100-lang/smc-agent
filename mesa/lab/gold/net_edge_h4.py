"""Experimental cost-aware candidate; frozen dates. Historical, no orders."""
import argparse, datetime as dt,json
import numpy as np
from sklearn.ensemble import HistGradientBoostingRegressor
from forward_eval import samples
from gold_spot import read_csv,metrics
from gold_transformer import tensors
def stamp(d):return dt.datetime.fromisoformat(d).replace(tzinfo=dt.UTC).timestamp()
def evaluate(train,nov,pooled):
 train=sorted(train);nov=sorted(nov);rows=train+nov
 h=4;t,e,y,l,s=samples(rows,h); Z,state=tensors(rows,t);Z=Z.reshape(len(t),24,9)
 X=np.column_stack([Z[:,-w:,:].mean(axis=1) for w in (1,4,12,24)]+[Z[:,-w:,:].std(axis=1) for w in (4,12,24)]+[state])
 # Regress each attainable side separately; both include execution at bid/ask.
 before=stamp('2026-08-01');gate=stamp('2026-09-01');cut=stamp('2026-10-01')
 fit=(e<=before)&(t>=stamp('2023-01-01' if pooled else '2026-01-01'))
 valid=(t>=gate)&(e<=cut)
 start_nov=nov[24][0]
 octo=(t>=cut)&(t<stamp('2026-11-01'));november=t>=start_nov
 preds=[]
 for side in (l,s):
  model=HistGradientBoostingRegressor(max_iter=110,max_leaf_nodes=7,min_samples_leaf=95,l2_regularization=5,random_state=17).fit(X[fit],np.clip(side[fit],-180,180))
  preds.append(model.predict(X)-1.)
 z=np.array(preds)
 sign=np.where(z[0]>=z[1],1,-1)
 edge=np.maximum(*z)
 def scores(mask,thr,detail=False):
  chosen=edge[mask]>=thr
  p=np.where(chosen,.5+.4*sign[mask],.5)
  z=metrics(p,y[mask],l[mask],s[mask],.1,1.)
  if detail and chosen.any():
   baseline=float(y[fit].mean()>.5)
   z['same_entry_reference']=metrics(np.full(int(chosen.sum()),baseline),y[mask][chosen],l[mask][chosen],s[mask][chosen],0,1.)
   z['net_bps_stress_3bps']=metrics(p,y[mask],l[mask],s[mask],.1,3.)['net_bps']
  return z
 candidates=[]
 for k in (0,1,2,3,5,8):
  res=scores(valid,k)
  if res['signals']>=12 and res['coverage_pct']>=5 and res['net_bps']>0:candidates.append((res['net_bps'],k))
 chosen=max(candidates)[1] if candidates else float('inf')
 return {'trained':int(fit.sum()),'threshold_net_bps':None if not candidates else chosen,'october':scores(octo,chosen,True),'november':scores(november,chosen,True)}
if __name__=='__main__':
 p=argparse.ArgumentParser(description=__doc__);p.add_argument('nov');p.add_argument('training',nargs='+');a=p.parse_args()
 rows=[r for path in a.training for r in read_csv(path)]
 assert len({r[0] for r in rows})==len(rows)
 nov=read_csv(a.nov)
 print(json.dumps({k:evaluate(rows,nov,v) for k,v in [('2026_only',False),('2023_2026',True)]},indent=2))
