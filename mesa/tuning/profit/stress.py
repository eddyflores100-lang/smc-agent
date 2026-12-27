"""Counterfactual spread and exploratory uncertainty. Never replace observed market files."""
import sys,csv,json
from pathlib import Path
import numpy as np
import pandas as pd

def fixed(src,dest):
    dest.mkdir(exist_ok=False)
    for p in sorted(src.glob('*.csv')):
        if p.stem<'2024-12': continue
        with open(dest/p.name,'x') as out, open(p) as f:
            out.write('slot,bid,ask\n')
            lines=csv.reader(f)
            assert next(lines)==['slot','bid','ask']
            for t,a,b in lines:
                mid=(float(a)+float(b))/2
                out.write(f'{t},{mid-.345:.6f},{mid+.345:.6f}\n')

def describe(file):
    d=pd.read_csv(file)
    assert d.slot.is_unique and d.slot.is_monotonic_increasing and d.bp.notna().all()
    k=d.decision.eq('keep')
    assert (k==(d.move.gt(-.5)&d.spread.le(1.005))).all()
    wk=(d.slot+259200)//604800
    b=pd.DataFrame(dict(allN=np.ones(len(d)),allBP=d.bp,n=k.astype(int),bp=d.bp*k)).groupby(wk).sum().to_numpy()
    idx=np.random.default_rng(913).integers(len(b),size=(10000,len(b)))
    a,s,n,p=b[idx].sum(axis=1).T
    assert np.all(n>0)
    q=lambda arr:np.quantile(arr,[.025,.975]).tolist()
    sens=[]
    for cut in [-.6,-.5,-.4]:
        for v in [1,1.005,1.01]:
            m=d.bp[d.move.gt(cut)&d.spread.le(v)]
            sens.append(dict(move=cut,ratio=v,n=len(m),meanBP=float(m.mean())))
    net=d[k].groupby(pd.to_datetime(d.slot,unit='s',utc=True).dt.strftime('%Y-%m')).bp.sum()
    return dict(weeks=len(b),meanCI=q(p/n),differenceCI=q(p/n-s/a),months=net.to_dict(),
        positiveMonths=int((net>0).sum()),sensitivity=sens)
if sys.argv[1]=='fixed':
    fixed(Path(sys.argv[2]),Path(sys.argv[3]))
else:
    print(json.dumps([describe(f) for f in sys.argv[1:]],allow_nan=False,indent=2))
