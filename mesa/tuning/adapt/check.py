"""Independent chronological verification and paired weekly descriptive intervals."""
import json,sys
import numpy as np
import pandas as pd

def test(path):
    d=pd.read_csv(path)
    assert d.slot.is_monotonic_increasing and d.slot.is_unique and d.net.notna().all()
    local=pd.to_datetime(d.slot,unit='s',utc=True).dt.tz_convert('America/New_York')
    assert (local.dt.hour//6==d.band).all()
    for r in d.itertuples():
        p=d[(d.slot>=r.slot-90*86400)&(d.slot+2190<r.slot)&(d.band==r.band)]
        expected='warmup' if len(p)<8 else 'skip' if p.net.clip(-20,20).mean() < -2 else 'take'
        assert expected==r.action and len(p)==r.n
    d['taken']=d.action.ne('skip').astype(int)
    d['amount']=d.net*d.taken
    d['size']=1
    d['week']=(d.slot+259200)//604800
    w=d.groupby('week')[['size','net','taken','amount']].sum().to_numpy()
    ix=np.random.default_rng(2712).integers(len(w),size=(10000,len(w)))
    a,b,c,f=w[ix].sum(axis=1).T
    def ci(y):return np.quantile(y,[.025,.975]).tolist()
    return dict(weeks=len(w),meanUSD=ci(f/c/10),meanDeltaUSD=ci((f/c-b/a)/10),
                skippedLosses=int(((d.net<0)&d.taken.eq(0)).sum()),missedWins=int(((d.net>0)&d.taken.eq(0)).sum()),
                netUSD=float(d.amount.sum()/10),netWithoutBestUSD=float((d.amount.sum()-d.amount.max())/10))
print(json.dumps([test(f) for f in sys.argv[1:]],allow_nan=False,indent=2))
