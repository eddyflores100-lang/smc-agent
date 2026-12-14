import numpy as np
import pandas as pd
from ensemble import windows,combine,choose,NAMES,fit_predict,TEST
rng=np.random.default_rng(3)
idx=pd.date_range('2020-01-01',periods=1800)
p=pd.Series(100+np.cumsum(rng.normal(size=len(idx))),index=idx)
z=windows(p)
copy=p.copy()
copy.iloc[750:]+=15
assert np.array_equal(z[:750],windows(copy)[:750])
X=rng.normal(size=(len(p),10))
ret=rng.normal(size=len(p))
q=fit_predict(X,z,ret,np.arange(450),np.arange(460,470))
assert q.shape==(10,6) and np.all((q>0)&(q<1))
frame=pd.DataFrame(rng.uniform(.45,.55,size=(len(idx),6)),columns=NAMES,index=idx)
frame['fast']=rng.random(len(p))>.5
frame['move']=ret
frame['end']=idx+pd.Timedelta(days=1)
frame['valid']=True
a,threshold=choose(combine(frame))
frame.loc[TEST:,'move']*=-1
b,other=choose(combine(frame))
assert np.array_equal(a.p.loc[:TEST],b.p.loc[:TEST]) and threshold==other
assert np.array_equal(a.estimate.loc[:TEST].dropna(),b.estimate.loc[:TEST].dropna())
print('Passed temporal invariance, probability and frozen threshold checks')
