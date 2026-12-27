"""Matched outcomes including opening/closing spread, ties, missing prices and selection losses."""
import sys,json
from pathlib import Path
import pandas as pd
import numpy as np

def blocks(x,v):
    b=pd.DataFrame({'n':np.ones(len(x)),'v':np.asarray(v)}).groupby(
        ((x.slot.to_numpy()+259200)//604800)).sum().to_numpy()
    if len(b)<8:
        return None
    i=np.random.default_rng(202612).integers(len(b),size=(3000,len(b)))
    sample=b[i].sum(axis=1)
    return np.quantile(sample[:,1]/sample[:,0],[.025,.975]).tolist()

def score(d,use,side):
    m=d[use].copy()
    z=m[m.dir.notna() & m.dir.ne(0)]
    y=z.dir
    p=side.loc[z.index]
    wins=p.eq(y)
    resolved=m[m.dir.notna()]
    net=np.where(side.loc[resolved.index].gt(0),resolved.long,resolved.short)
    direct=m[m.target.notna()]
    return dict(issued=len(m),coverage=len(m)/len(d),n=len(z),hits=int(wins.sum()),
        up=int(y.gt(0).sum()),constant=int(max(y.gt(0).sum(),y.lt(0).sum())),
        ties=int(m.dir.eq(0).sum()),missing=int(m.dir.isna().sum()),
        sameOldHits=int(z.old.eq(y).sum()),ci=blocks(z,wins),
        directN=len(direct),directHits=int(direct.target.eq(side.loc[direct.index]).sum()),
        spreadWins=int((net>0).sum()),netN=len(net),meanBP=float(net.mean()) if len(net) else None,
        stressBP=float(net.mean()-1) if len(net) else None,netCI=blocks(resolved,net))

def audit(d):
    a=d.prev.eq(1)
    b=d.selected.eq(1)
    agree=np.sign(d.raw)
    assert (d.old[b]==agree[b]).all()
    return dict(eligible=len(d),original=score(d,a,d.old),session=score(d,b,agree),
              ungated=score(d,d.strong.eq(1),agree),common=score(d,a&b,d.old),
              removed=score(d,a&~b,d.old),added=score(d,b&~a,agree))

def hourly(d):
    # Fully causal sensitivity analysis. Never lower the actual filter in production.
    r=d.raw.shift().rolling(800,min_periods=800).quantile(.9)
    a=d.prev.eq(1)
    ready=r.notna()
    return dict(eligible=len(d),original=score(d,a,d.old),
                fixedAfterWarmup=score(d[ready],a[ready],d.old) if ready.any() else None,
                rolling=score(d[ready],d.raw[ready].ge(r[ready]),d.old) if ready.any() else None)
if __name__=='__main__':
    p=Path(sys.argv[1])
    f=pd.read_csv(p)
    out={}
    for h,fn in [(30,audit),(60,hourly)]:
        a=f[f.h.eq(h)]
        assert a.slot.is_unique and a.slot.is_monotonic_increasing and len(a)>0
        r=fn(a)
        out[h]=dict(total=r,annual={str(k):fn(g) for k,g in a.groupby(pd.to_datetime(a.slot,unit='s',utc=True).dt.year)})
        print('AUDIT',h,json.dumps(r,allow_nan=False))
    p.with_suffix('.json').write_text(json.dumps(out,allow_nan=False,indent=2)+'\n')
