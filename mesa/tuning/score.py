"""Point-in-time reports. All controls are recomputed on the exact same slots."""
import argparse
import json
from pathlib import Path
import numpy as np
import pandas as pd


def interval(d,values):
    # Shift epoch Thursday -> Monday for whole UTC weeks. Preserve varying group sizes.
    weeks=(d.slot+3*86400)//604800
    if weeks.nunique()<8:
        return None
    blocks=pd.DataFrame(dict(n=1,v=values),index=d.index).groupby(weeks).sum().to_numpy()
    rng=np.random.default_rng(1442)
    sample=blocks[rng.integers(len(blocks),size=(3000,len(blocks)))].sum(axis=1)
    return np.quantile(sample[:,1]/sample[:,0],[.025,.975]).tolist()


def table(g,delay=False):
    h=int(g.minutes.iloc[0]) if len(g) else 0
    y=g.delay if delay else g.y
    good=y.notna()
    if delay or h==60:
        good &= y.ne(0)
    z=g[good]
    if not len(z):
        return dict(n=0,missing=int(y.isna().sum()))
    a=y[good]
    hit=z.side.eq(a)
    valid=z.refP.notna() & z.refSide.notna()
    comp=z.loc[valid]
    baseline=comp.refSide.eq(a.loc[valid])
    delta=hit.loc[valid].astype(int)-baseline.astype(int)
    directional=comp.refSide.ne(0)
    up=int(a.gt(0).sum())
    down=int(a.lt(0).sum())
    out=dict(n=len(z),hits=int(hit.sum()),rate=float(hit.mean()),up=up,down=down,constant=int(a.value_counts().max()),
             callsUp=int(z.side.eq(1).sum()),missing=int(y.isna().sum()),excludedTies=int((~good&y.notna()).sum()),
             weeks=int(((z.slot+3*86400)//604800).nunique()),
             span_days=float((z.end.max()-z.slot.min())/86400),
             paired=dict(n=len(comp),hits=int(hit[valid].sum()),reference=int(baseline.sum()),
                         gained=int((delta==1).sum()),lost=int((delta==-1).sum()),
                         referenceDirectional=dict(n=int(directional.sum()),hits=int(hit.loc[valid][directional].sum()),
                                                   reference=int(baseline[directional].sum())),
                         lift95=interval(comp,delta)),accuracy95=interval(z,hit.astype(int)))
    if up and down:
        out['balanced']=float((hit[a.gt(0)].mean()+hit[a.lt(0)].mean())/2)
    if delay:
        net=np.where(z.side>0,z.longBP,np.where(z.side<0,z.shortBP,0.))
        out.update(cleared=int((net>0).sum()),avgNetBP=float(net.mean()),stressBP=float(net.mean()-1))
    elif len(comp):
        target=a.loc[valid].gt(0).astype(float)
        loss=(comp.prob-target)**2
        base=(comp.refP-target)**2
        out['paired'].update(brier=float(loss.mean()),refBrier=float(base.mean()),
                             deltaBrier95=interval(comp,loss-base))
    return out


def report(g):
    selected=g[g.selected]
    h=int(g.minutes.iloc[0])
    out=dict(total=len(g),issued=len(selected),coverage=len(selected)/len(g),all=table(g),
             filtered=table(selected),delayed=table(selected,True),allDelayed=table(g,True))
    a=out['filtered']
    # This only flags a historical screen. Never grants production status.
    out['historicalScreen']=bool(a['n']>=100 and 100*a['hits']>76*a['n'] and
        a['span_days']>=56 and a['weeks']>=8 and out['coverage']>=.05 and not a['missing'] and
        a['hits']>a['constant'] and a['paired']['hits']>a['paired']['reference'])
    return out


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('folder',type=Path)
    args=parser.parse_args()
    results={}
    for h in (60,30,'Lag','Risk'):
        a=pd.read_csv(args.folder/f'test{h}.csv')
        assert a.slot.is_monotonic_increasing and a.slot.is_unique and a.minutes.eq(30 if h==30 else 60).all()
        stamp=pd.to_datetime(a.slot,unit='s',utc=True)
        results[h]={'combined':report(a)}
        for k,g in a.groupby(stamp.dt.year):
            results[h][str(k)]=report(g)
        print(h,stamp.min(),stamp.max(),json.dumps(results[h]['combined'],indent=1))
    (args.folder/'scores.json').write_text(json.dumps(results,indent=2,allow_nan=False)+'\n')


if __name__=='__main__':
    main()
