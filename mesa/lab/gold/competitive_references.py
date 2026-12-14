"""Auditable mechanical references, not vendor proprietary products or trading advice."""
import argparse,json
import numpy as np
from gold_spot import metrics,read_csv
from forward_eval import samples

def run(rows):
    rows=sorted(rows)
    a=np.array(rows)
    midpoint=(a[:,2]+a[:,4])/2
    ix={int(r[0]):i for i,r in enumerate(rows)}
    results={}
    for h in (1,4):
        t,_,y,L,S=samples(rows,h)
        if not len(t):
            results[f'H{h}']={'status':'insufficient_data'}
            continue
        j=np.array([ix[int(v)] for v in t])
        prev=np.sign((a[j-1,2]+a[j-1,4])-(a[j-1,1]+a[j-1,3]))
        ma=np.array([np.sign(midpoint[i-4:i].mean()-midpoint[i-12:i].mean()) for i in j])
        # No gate/parameters tuned on the report window; missing and non-contiguous history abstain.
        cont=np.array([np.all(np.diff(a[i-12:i+1,0])==3600) for i in j])
        ma=np.where(cont,ma,0)
        choices={'siempre_baja':np.full(len(j),-1),'persistencia_ultima_hora':prev,'reversion_ultima_hora':-prev,'tendencia_sma_4_12':ma}
        results[f'H{h}']={name:metrics(.5+.4*v,y,L,S,.1,1.) for name,v in choices.items()}
    return {'mode':'retrospective_references_not_vendor', 'slippage_bps':1., 'results':results}

if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('prices')
    print(json.dumps(run(read_csv(p.parse_args().prices)),indent=2))
