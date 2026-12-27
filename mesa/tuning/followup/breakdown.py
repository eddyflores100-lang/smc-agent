"""Diagnostic only. Never feed the reported month or realized spread back into selection."""
import json,sys
import pandas as pd
import numpy as np

def describe(d):
    valid=d[d.dir.notna()]
    signed=valid[valid.dir.ne(0)]
    net=np.where(valid.old.gt(0),valid.long,valid.short)
    return dict(issued=len(d),missing=len(d)-len(valid),n=len(signed),
                hits=int((signed.old==signed.dir).sum()),positive=int((net>0).sum()),
                meanBP=float(net.mean()) if len(net) else None)

data=pd.read_csv(sys.argv[1]).query('h==30 and selected==1').copy()
assert (np.sign(data.raw)==data.old).all()
dates=pd.to_datetime(data.slot,unit='s',utc=True)
byMonth={m:describe(d) for m,d in data.groupby(dates.dt.strftime('%Y-%m'))}
bySide={str(y):{k:describe(d[d.old==s]) for s,k in [(1,'long'),(-1,'short')]}
        for y,d in data.groupby(dates.dt.year)}
print(json.dumps(dict(total=describe(data),bySide=bySide,byMonth=byMonth),indent=2,allow_nan=False))
