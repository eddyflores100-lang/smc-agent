"""Ablations use the same reduced logistic model and calibration split. No retraining on test dates."""
import numpy as np
import json
from fit import jan,logits
from sklearn.metrics import brier_score_loss
import calendar
utc=lambda m,d:calendar.timegm((2026,m,d,0,0,0))
groups={'reduced':[],'rsi':[10,11],'macd':[12,13],'bands':[14,15],'kaufman':[16,17,18],
        'risk':[19,20,21,24,29],'spread':[25,26,27],'serial':[22,23,28,30,31]}
def main():
    with open('examples.jsonl') as f:
        rows=[json.loads(line) for line in f]
    t=np.array([r['t'] for r in rows])
    X=np.array([r['x'] for r in rows])
    train=t+2190<jan(2024)
    cal=(t>=jan(2024))&(t+2190<jan(2025))
    periods={'long':(t>=jan(2025))&(t+2190<utc(10,20)), 'recent':(t>=utc(11,1))&(t+2190<utc(12,19))}
    v=X[:,4:]
    z=np.clip((v-v[train].mean(0))/v[train].std(0).clip(min=1e-6),-4,4)
    h=np.column_stack([np.eye(n)[X[:,j].astype(int)] for j,n in enumerate([48,48,48,7])])
    output={}
    for key in ['up','win']:
        y=np.array([r['y'][key] for r in rows],dtype=int)
        ans=output[key]={}
        for name,idx in groups.items():
            a=np.column_stack([h,z[:,:6],z[:,[i-4 for i in idx]]])
            g=logits(a[train],y[train],.02)
            q=g.decision_function(a).reshape(-1,1)
            model=logits(q[cal],y[cal],.3)
            p=model.predict_proba(q)[:,1]
            ans[name]={k:round(brier_score_loss(y[test],p[test]),9) for k,test in periods.items()}
        print('STATS10','groups_'+key,json.dumps(ans,separators=(',',':')))
    with open('groups10.json','w') as f:json.dump(output,f)
if __name__=='__main__':main()
