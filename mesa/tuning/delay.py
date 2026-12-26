"""Independent target at +5/+65 minutes. Does not reuse primary labels or the 2024 gate."""
import argparse
import json
import numpy as np
from fit import Path, train, load, cutoff, mixture, decisions, FIELDS, NAMES


def delayed_frame(x):
    # Technical's fixed inputs were trained through 2021. Only combine from 2022.
    return x.assign(y=x.delay, end=x.slot+3900)


def tune_delayed(d):
    f=delayed_frame(d)
    learn=f[f.end+90<cutoff(2025)]
    folds,labels=[],[]
    report=[]
    for year in (2022,2023):
        params,apply=train(learn,cutoff(year),60)
        z=learn[(learn.slot>=cutoff(year)) & (learn.end+90<cutoff(year+1)) &
                learn.y.notna() & learn.y.ne(0)]
        assert params['latest']+90 < z.slot.min()
        folds.append(np.column_stack([apply(z)[0],z.refP]))
        labels.append(z.y.gt(0).to_numpy().astype(float))
        report.append(dict(year=year,fit=params['n'],held=len(z)))
    oof=np.vstack(folds)
    target=np.concatenate(labels)
    w=mixture(oof,target)
    if not np.any(w):
        raise ValueError('No nonconstant forecast supported')
    params,run=train(learn,cutoff(2024),60)

    def forecast(frame):
        p,flat=run(frame)
        return decisions(frame,np.column_stack([p,frame.refP]),flat,w)
    cal=learn[learn.slot>=cutoff(2024)]
    assert params['latest']+90 < cal.slot.min() and cal.end.max()+90<cutoff(2025)
    cut=float(forecast(cal).edge.quantile(.90))
    params.update(version='xau-lag-1',minutes=60,delay=5,cut=cut,weights=w.tolist(),
                  gateN=len(cal),gateLast=int(cal.end.max()),folds=report,
                  oofBrier=dict(zip(NAMES+['technical'],((oof-target[:,None])**2).mean(axis=0).tolist())))

    def infer(frame):
        r=forecast(delayed_frame(frame))
        return r.assign(selected=r.edge.ge(cut) & r.side.ne(0))
    return params,infer


if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('input',type=Path)
    p.add_argument('output',type=Path)
    args=p.parse_args()
    x=load(args.input,60)
    model,run=tune_delayed(x)
    print('H1 +5 +65',model['weights'],model['cut'],model['oofBrier'],flush=True)
    test=run(x[x.slot>=cutoff(2025)])
    test.drop(columns=FIELDS).to_csv(args.output/'testLag.csv',index=False)
    for i,key in [(3,'network'),(4,'boost')]:
        if not model['weights'][i]:
            del model[key]
    (args.output/'lag.mjs').write_text('export default '+json.dumps(model,separators=(',',':'),allow_nan=False)+'\n')
