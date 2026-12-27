"""Exploratory cost hurdle. Test only, never invoked during collection."""
import json,sys
import numpy as np
import pandas as pd
from sklearn.preprocessing import StandardScaler
from sklearn.linear_model import Ridge
from train import features,load,cutoff
from audit import score

d=load(sys.argv[1],30)
t=d[(d.slot+2190<cutoff(2024))&d.longBP.notna()&d.shortBP.notna()]
# The two sides' average loss approximates the spread from entry and exit.
# The signed half-difference estimates the move. Cap only training responses.
targets=np.column_stack([((t.longBP-t.shortBP)/2).clip(-50,50),
                         (-(t.longBP+t.shortBP)/2).clip(0,10)])
scaler=StandardScaler().fit(features(t))
def x(rows):
    return scaler.transform(features(rows)).clip(-4,4)
tx=x(t)
test=d[d.slot>=cutoff(2025)].copy()
decisions=pd.read_csv(sys.argv[2]).query('h==30').reset_index(drop=True)
assert np.array_equal(test.slot.to_numpy(),decisions.slot.to_numpy())
vx=x(test)
side=decisions.old

chosen=decisions.selected.eq(1)
def summarize(z,edge):
    a=chosen.loc[z.index]
    e=edge.loc[z.index]
    return dict(eligible=len(z),reference=score(z,a,side),
        predictedAboveSpread=score(z,a & e.gt(0),side),
        oneBPBuffer=score(z,a & e.gt(1),side))

out={}
frozen=dict(center=scaler.mean_.tolist(),scale=scaler.scale_.tolist(),models={})
for alpha in (30000,3000,300):
    model=Ridge(alpha=alpha).fit(tx,targets)
    frozen['models'][str(alpha)]=dict(weights=model.coef_.tolist(),bias=model.intercept_.tolist())
    movement,cost=model.predict(vx).T
    edge=movement*side-np.maximum(cost,0)
    out[str(alpha)]=dict(maxEdge=float(edge[chosen].max()),total=summarize(decisions,edge),
        annual={str(y):summarize(z,edge) for y,z in decisions.groupby(pd.to_datetime(decisions.slot,unit='s',utc=True).dt.year)})
with open(sys.argv[3],'w') as f:
    json.dump(frozen,f,allow_nan=False)
print(json.dumps(dict(training=len(t),sensitivity=out),indent=2,allow_nan=False))
