"""Frozen spot XAU/USD research. Training never consumes a settlement from the test period."""
from pathlib import Path
import argparse
import json
import numpy as np
import pandas as pd
from scipy.optimize import minimize
from sklearn.ensemble import GradientBoostingClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.neural_network import MLPClassifier
from sklearn.preprocessing import StandardScaler

NAMES = ['clock', 'tape', 'interactions', 'network', 'trees']
COLUMNS = ['slot','minutes','refP','refSide','ret','delay','longBP','shortBP']
FIELDS = ['x'+str(i) for i in range(95)]
D = 86400
SEED = 26012


def cutoff(year):
    return int(pd.Timestamp(f'{year}-01-01', tz='UTC').timestamp())


def load(path, h):
    a = pd.read_csv(path, header=None, names=COLUMNS+FIELDS, float_precision='round_trip')
    x = a[a.minutes.eq(h)].copy().reset_index(drop=True)
    if not len(x) or not x.slot.is_unique or not x.slot.is_monotonic_increasing or (x.slot%(h*60)).any():
        raise ValueError('Bad timeline')
    if not np.isfinite(x[FIELDS]).all(axis=None):
        raise ValueError('Incomplete features')
    eps = .5 if h == 30 else 1e-8
    x['y'] = np.sign(x.ret).where(x.ret.abs()>eps, 0.).where(x.ret.notna())
    x['end'] = x.slot + h*60
    return x


def pack_linear(model):
    return dict(b=float(model.intercept_[0]), w=model.coef_[0].tolist())


def train(x, stop, h):
    # Exclude every label that might have arrived at or after the fold boundary.
    f = x[(x.end+90 < stop) & x.y.notna()]
    if len(f)<500 or f.minutes.ne(h).any():
        raise ValueError('Insufficient training observations')
    scale = StandardScaler().fit(f[FIELDS])
    z = scale.transform(f[FIELDS]).clip(-4,4)
    use = f.y.ne(0).to_numpy()
    y = (f.y.to_numpy()[use]>0).astype(int)
    a = z[use]
    out = dict(stop=stop, n=len(f), directional=len(y), latest=int(f.end.max()),
               center=scale.mean_.tolist(), scale=scale.scale_.tolist(), linear=[])
    # A separate probability for a flat 30m move keeps the v3 definition of "up".
    if h==30:
        flat = LogisticRegression(C=.001, max_iter=500).fit(z[:,:63], ~use)
        out['flat'] = pack_linear(flat)
    models = []
    for count,c in ((36,.0006),(63,.0002),(95,.00008)):
        m = LogisticRegression(C=c,max_iter=500).fit(a[:,:count],y)
        models.append(m)
        out['linear'].append(pack_linear(m))
    net = MLPClassifier(hidden_layer_sizes=(8,), activation='tanh',alpha=8., batch_size=512,
                        max_iter=65, learning_rate_init=.002, random_state=SEED).fit(a,y)
    out['network'] = dict(w=net.coefs_[0].T.tolist(), b=net.intercepts_[0].tolist(),
                          output=net.coefs_[1].ravel().tolist(), bias=float(net.intercepts_[-1][0]))
    boost = GradientBoostingClassifier(n_estimators=38, learning_rate=.045, min_samples_leaf=180,
                 max_depth=2, max_features=.55, random_state=SEED).fit(a,y)
    trees = []
    for tree in boost.estimators_.ravel():
        t = tree.tree_
        trees.append([[int(t.feature[j]),float(t.threshold[j]),int(t.children_left[j]),int(t.children_right[j]),
                       float(t.value[j,0,0]*boost.learning_rate)] for j in range(t.node_count)])
    out['boost'] = dict(bias=float(np.log(y.mean()/(1-y.mean()))),trees=trees)

    def apply(d):
        v = scale.transform(d[FIELDS]).clip(-4,4)
        p = [m.predict_proba(v[:,:m.n_features_in_])[:,1] for m in models+[net,boost]]
        p0 = flat.predict_proba(v[:,:63])[:,1] if h==30 else np.zeros(len(d))
        return np.column_stack(p),p0
    return out,apply


def mixture(oof,y):
    # Convex mix with the unused mass anchored at 50%. Stabilize weak forecasts.
    def loss(w):
        err = .5 + (oof-.5)@w-y
        return (err@err + .15*(w@w))
    fit = minimize(loss,np.ones(oof.shape[1])*.12,method='SLSQP',
                   constraints={'type':'ineq','fun':lambda w:1.-w.sum()},
                   bounds=[(0.,1.)]*oof.shape[1],tol=1e-10)
    if not fit.success:
        raise ValueError(fit.message)
    z = np.where(fit.x<1e-6,0.,fit.x)
    return z/max(1.,z.sum())


def decisions(d, p, flat, w):
    conditional = .5 + (p-.5)@w
    up = (1-flat)*conditional
    down = 1-flat-up
    chosen = np.where(flat>np.maximum(up,down),0,np.sign(conditional-.5))
    score = np.abs(up-down)
    return d.assign(prob=up,flat=flat,side=chosen,edge=score)


def tune(x,h):
    # 2022 and 2023 use expanding out-of-fold predictions. 2024 only sets the gate.
    learn=x[x.end+90<cutoff(2025)]
    folds,y = [],[]
    audit=[]
    for year in (2022,2023):
        params, run=train(learn,cutoff(year),h)
        d=learn[(learn.slot>=cutoff(year)) & (learn.end+90<cutoff(year+1)) &
                learn.y.notna() & learn.y.ne(0)]
        assert params['latest']+90 < d.slot.min()
        folds.append(run(d)[0])
        y.append(d.y.gt(0).to_numpy().astype(float))
        audit.append(dict(year=year,fit=params['n'],held=len(d)))
    target=np.concatenate(y)
    oof=np.vstack(folds)
    w=mixture(oof,target)
    if not np.any(w):
        raise ValueError('no nonconstant forecast supported')
    params,run=train(learn,cutoff(2024),h)
    cal=learn[learn.slot>=cutoff(2024)]
    assert params['latest']+90 < cal.slot.min() and cal.end.max()+90 < cutoff(2025)
    ref=decisions(cal,*run(cal),w)
    limit=float(ref.edge.quantile(.90))
    params.update(version='xau-shadow-1',minutes=h,cut=limit,weights=w.tolist(),
                  folds=audit,gateN=len(cal),gateLast=int(cal.end.max()),
                  oofBrier=dict(zip(NAMES,((oof-target[:,None])**2).mean(axis=0).tolist())))
    def apply(d):
        r=decisions(d,*run(d),w)
        return r.assign(selected=r.edge.ge(limit) & r.side.ne(0))
    return params,apply


def main():
    cli=argparse.ArgumentParser()
    cli.add_argument('input', type=Path)
    cli.add_argument('output', type=Path)
    args=cli.parse_args()
    args.output.mkdir(exist_ok=True,parents=True)
    models={}
    for h in (60,30):
        x=load(args.input,h)
        params,run=tune(x,h)
        print(h,'weights',params['weights'],'gate',params['cut'],'oof',params['oofBrier'],flush=True)
        models[str(h)]=params
        test=run(x[x.slot>=cutoff(2025)])
        test.drop(columns=FIELDS).to_csv(args.output/f'test{h}.csv',index=False)
        # Minimize the inference payload without changing a single predicted probability.
        for i,key in [(3,'network'),(4,'boost')]:
            if not params['weights'][i]:
                del params[key]
    (args.output/'weights.mjs').write_text('export default '+json.dumps(models,allow_nan=False,separators=(',',':'))+'\n')


if __name__=='__main__':
    main()
