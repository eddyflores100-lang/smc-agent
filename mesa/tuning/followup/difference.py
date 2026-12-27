"""Exploratory paired weekly bootstrap of the two selection policies."""
import pandas as pd
import numpy as np
import sys,json
d=pd.read_csv(sys.argv[1]).query('h==30 and dir==dir').copy()
d['wk']=(d.slot+259200)//604800
d['hit']=(d.old==d.dir).astype(int)
d['ret']=np.where(d.old>0,d.long,d.short)
d['directional']=d.dir.ne(0).astype(int)
d['total']=1
d.loc[d.dir==0,'hit']=0
byweek=[]
for k in ['prev','selected']:
    z=d[d[k]==1].groupby('wk')[['hit','directional','ret','total']].sum()
    byweek.append(z.reindex(d.wk.unique(),fill_value=0).to_numpy())
i=np.random.default_rng(20261226).integers(len(byweek[0]),size=(10000,len(byweek[0])))
def samples(b):
    h,n,m,c=b[i].sum(axis=1).T
    return np.column_stack((100*h/n,m/c))
delta=samples(byweek[1])-samples(byweek[0])
print(json.dumps(dict(weeks=len(byweek[0]),metrics=['hit delta in points','mean net delta in bp'],
    lower=np.quantile(delta,.025,axis=0).tolist(),upper=np.quantile(delta,.975,axis=0).tolist()),indent=2))
