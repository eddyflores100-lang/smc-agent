"""Chronological H1/H4 XAU/USD paper scorecard, executable bid/ask, no orders."""
import argparse
import json
import numpy as np
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from gold_spot import read_csv, metrics
from gold_transformer import PatchTransformer, tensors, iso


def samples(rows, horizon):
    if horizon not in (1, 4):
        raise ValueError("Only H1/H4 supported")
    a = np.asarray(sorted(rows), dtype=float)
    if a.ndim != 2 or a.shape[1] != 5 or not np.isfinite(a).all():
        raise ValueError("Expected finite, paired XAU/USD OHLC sides")
    times = a[:, 0]
    if np.any(np.diff(times) <= 0) or np.any(times % 3600):
        raise ValueError("Expected unique UTC hour starts")
    if np.any(a[:, 1:] <= 0) or np.any(a[:, 3:] <= a[:, 1:3]):
        raise ValueError("Nonpositive or crossed bid/ask")
    j = np.array([i for i in range(24, len(a)-horizon+1)
                  if times[i] % (horizon*3600) == 0
                  and times[i+horizon-1]-times[i-1] == horizon*3600], dtype=int)
    e = j+horizon-1
    op = (a[j, 1]+a[j, 3])/2
    cl = (a[e, 2]+a[e, 4])/2
    return times[j], times[e]+3600, (cl > op).astype(int), (a[e,2]-a[j,3])/op*1e4, (a[j,1]-a[e,4])/op*1e4


def assess(rows, cutoff, horizon, slip, score_after):
    T, E, y, L, S = samples(rows, horizon)
    n = int(np.searchsorted(T, cutoff))
    if n < 300 or not np.any(T>=score_after):
        return {"status": "insufficient_data", "before_cutoff": n, "after_cutoff": len(T)-n}
    a, b = int(.6*n), int(.8*n)
    train = (T < T[a]) & (E <= T[a])
    calibrate = (T >= T[a]) & (T < T[b]) & (E <= T[b])
    tune = (T >= T[b]) & (T < cutoff) & (E <= cutoff)
    test = T >= score_after
    Z, state = tensors(rows, T)
    X = Z.reshape(len(T),24,9)
    X = np.column_stack([X[:,-w:,:].mean(axis=1) for w in (1,4,24)])
    majority = int(y[train].mean() > .5)
    model = PatchTransformer().fit(Z[train], y[train])
    reg = make_pipeline(StandardScaler(), LogisticRegression(C=.2)).fit(X[train],y[train])
    up = np.bincount(state[train], weights=y[train], minlength=4)
    count = np.bincount(state[train], minlength=4)
    p = ((up+5)/(count+10))[state]
    raw = np.column_stack((model.predict(Z), np.log(p/(1-p)), reg.decision_function(X)))
    report = {"majority": metrics(np.full(test.sum(), majority),y[test],L[test],S[test],0,slip)}
    for name, cols in (("transformer", [0]), ("bayes_ema",[1]), ("fusion",[0,1,2])):
        f = raw[:, cols]
        score = LogisticRegression(C=.2).fit(f[calibrate],y[calibrate]).predict_proba(f)[:,1]
        ranges = []
        for cut in (0,.02,.04,.06,.08,.1,.12,.15,.2):
            d = metrics(score[tune],y[tune],L[tune],S[tune],cut,slip)
            if d["signals"] >= 100 and d["coverage_pct"] >= 5 and d["net_bps"] > 0:
                ranges.append((d["net_bps"],cut))
        cut = max(ranges)[1] if ranges else 1
        d = metrics(score[test],y[test],L[test],S[test],cut,slip)
        chosen = np.abs(score[test]-.5)>=cut-1e-12
        base = metrics(np.full(chosen.sum(), majority), y[test][chosen], L[test][chosen],
                       S[test][chosen], 0, slip) if chosen.any() else None
        d.update(threshold=None if cut==1 else cut, baseline_same_entries=base,
                 passes=bool(base and d["signals"]>=100 and d["coverage_pct"]>=5
                             and d["net_bps"]>0 and d["net_bps"]>base["net_bps"]
                             and d["selected_accuracy_pct"]>base["selected_accuracy_pct"]))
        report[name] = d
    return {"status":"scored", "split":{k:int(v.sum()) for k,v in
            zip(("train","calibrate","tune","test"),(train,calibrate,tune,test))},
            "test_utc":[iso(T[test][0]),iso(E[test][-1])],"models":report}


if __name__ == '__main__':
    import datetime as dt
    import hashlib
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('training')
    p.add_argument('external_november')
    a=p.parse_args()
    cutoff=int(dt.datetime(2026,11,1,tzinfo=dt.timezone.utc).timestamp())
    end=int(dt.datetime(2026,12,1,tzinfo=dt.timezone.utc).timestamp())
    tr=sorted(read_csv(a.training)); nov=sorted(read_csv(a.external_november))
    if len(nov)<25 or not tr or tr[-1][0]>=cutoff or nov[0][0]<cutoff or nov[-1][0]>=end:
        raise ValueError('Requires separate pre-Nov training and November test; no overlap')
    # Price source changes: H1/H4 feature tensors require 24 completed bars.
    # All November labels are excluded from fitting/calibration/threshold selection.
    eligible=nov[24][0]
    out={'mode':'historical_cross_provider_not_live','cutoff_utc':iso(cutoff),
         'november_warmup_bars':24,'score_from_utc':iso(eligible),'slip_bps':1.0,
         'input_sha256':{name:hashlib.sha256(open(path,'rb').read()).hexdigest()
                    for name,path in [('train',a.training),('november',a.external_november)]},
         **{f'H{h}':assess(tr+nov,cutoff,h,1.,eligible) for h in (1,4)}}
    print(json.dumps(out,indent=2))
