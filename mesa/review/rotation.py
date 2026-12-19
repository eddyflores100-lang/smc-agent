"""Prequential H1 XAU/USD spot study. Inputs at t, labels strictly before t, paper only."""
import numpy as np
import pandas as pd
from sklearn.linear_model import LogisticRegression
from sklearn.preprocessing import StandardScaler

H = pd.Timedelta(hours=1)
START = pd.Timestamp("2024-01-01")
FREEZE = pd.Timestamp("2026-10-01")


def features(x, oof, news):
    """Price context never uses realized forward returns or future spreads."""
    m = x.loc[oof.index]
    z = oof.sub(.5).copy()
    z["spread"] = m.spread / m.range60.clip(lower=.1)
    z["news"] = news.astype(float)
    z["vol"] = np.log1p(m.vol60)
    z["shock"] = m.jump
    z["sweep"] = m.downSweep - m.upSweep
    z["vote"] = oof.mean(axis=1)-.5
    z["disagreement"] = oof.std(axis=1)
    z["london"] = m.london - m.hour
    z["weekday"] = m.weekday
    for h in range(16):
        z["slot"+str(h)] = m.hour.eq(h).astype(float)
    for j in (5, 15, 60, 180):
        k = str(j)
        z["move"+k] = m["move"+k] / m["range"+k].clip(lower=.1)
        z["position"+k] = m["pos"+k]-.5
        z["pressure"+k] = m["pressure"+k]
    # Finished intraday moves, aggregated by active trading days, including the current one to t.
    daily = m.move60.groupby(m.index.normalize()).sum()
    partial = m.move60.groupby(m.index.normalize()).cumsum()
    for w in (1, 5, 20, 60):
        lagged = daily.shift().rolling(w, min_periods=1).sum().fillna(0)
        z["trend"+str(w)] = np.tanh((partial + lagged.reindex(m.index.normalize()).to_numpy()) /
                                    (np.maximum(m.vol180, .1) * np.sqrt(960*w)))
    for k in ("vol", "trend5", "move60", "spread", "news", "shock"):
        z["vote_"+k] = z.vote*z[k]
    if not (z.index.is_unique and z.index.is_monotonic_increasing and np.isfinite(z.to_numpy()).all()):
        raise ValueError("Invalid inputs for chronological study")
    return z


def heads(z, outcomes, start="2023-01"):
    """One directional and two net-profit models on past, completed outcomes."""
    d = outcomes.reindex(z.index)
    clean = np.isfinite(d[["move","long","short"]]).all(axis=1)
    folds = []
    for month in pd.period_range(start, min(z.index[-1], FREEZE).to_period("M"), freq="M"):
        cut = month.start_time
        test = (z.index >= cut) & ((z.index < (month+1).start_time) | (cut == FREEZE))
        if not test.any():
            continue
        train = clean & (z.index+H < cut) & (z.index >= cut-pd.DateOffset(years=4))
        assert train.sum() >= 500 and z.index[train].max()+H < z.index[test].min()
        scaler = StandardScaler().fit(z[train])
        a = np.clip(scaler.transform(z[train]), -4, 4)
        b = np.clip(scaler.transform(z[test]), -4, 4)
        wt = np.exp2(-(cut-z.index[train]).days.to_numpy()/365)
        pred = pd.DataFrame(index=z.index[test])
        for key in ["move", "long", "short"]:
            values = d.loc[train,key].to_numpy()
            use = values!=0 if key=="move" else np.ones(len(values), dtype=bool)
            if np.unique(values[use]>0).size != 2:
                raise ValueError("Missing label class")
            fit = LogisticRegression(C=.0003,max_iter=250).fit(a[use],values[use]>0,sample_weight=wt[use])
            pred[key] = fit.predict_proba(b)[:,1]
        pred["baseUp"] = float(d.loc[train & d.move.ne(0),"move"].gt(0).mean())
        folds.append(pred)
    return pd.concat(folds)


def combine(experts, moves):
    """Discounted expert losses. No update until the prediction horizon is past."""
    t = experts.index
    assert t.is_unique and t.is_monotonic_increasing and moves.index.equals(t)
    y = moves.to_numpy()
    p = experts.to_numpy().clip(.01,.99)
    # Center on the neutral forecast. This changes no pairwise weight ratios.
    loss = -np.log(np.where(y[:,None]>0,p,1-p)*2)
    valid = np.isfinite(y) & (y!=0)
    state = np.zeros(p.shape[1])
    weights = np.empty_like(p)
    past = np.searchsorted((t+H).asi8, t.where(t < FREEZE, FREEZE).asi8, side="left")
    j = 0
    for i, stop in enumerate(past):
        while j < stop:
            if valid[j]:
                state = .998*state + loss[j]
            j += 1
        w = np.exp(-.6*(state-state.min()))
        weights[i] = .85*w/w.sum() + .15/len(w)
    return pd.Series((weights*p).sum(axis=1),index=t), weights


def recenter(p, outcomes, fitted):
    """Causal bias adjustment. All outcome updates and filter references stop on 1 October."""
    t = p.index
    assert t.is_unique and t.is_monotonic_increasing and outcomes.index.equals(t)
    known = np.searchsorted((t+H).asi8, t.where(t<FREEZE, FREEZE).asi8, side="left")
    # Use both a short and a slow estimate, each shrunk toward zero correction.
    valid = outcomes.notna() & outcomes.ne(0)
    error = (outcomes.gt(0).astype(float)-p).where(valid,0)
    def rolling_sum(series,window):
        cs = np.r_[0.,series.to_numpy(dtype=float).cumsum()]
        return cs[known] - cs[np.maximum(known-window,0)]
    change = sum(rolling_sum(error,window)/(rolling_sum(valid,window)+prior)*weight
                 for window,prior,weight in [(320,640,.4),(1600,800,.6)])
    adjusted = (p + np.clip(change,-.035,.035)).clip(.01,.99)
    quality = fitted.long.where(adjusted>.5,fitted.short)
    # The old fixed cutoff selected most of 2026. Score only the historical upper
    # tail of expected cost coverage and require above-median directional strength.
    def trailing(series,quantile):
        thresholds = series.rolling(1000,min_periods=500).quantile(quantile).to_numpy()
        return np.r_[np.nan,thresholds][known]
    strong = (adjusted-.5).abs()
    chosen = (quality>=trailing(quality,.85)) & (strong>=trailing(strong,.50))
    return adjusted,chosen


def forecast(z, d, reference):
    fitted = heads(z,d)
    t = fitted.index
    inputs = reference.loc[t,["prior","neural","adaptive"]].copy()
    inputs["context"] = fitted.move
    inputs["net"] = .5 + .5*(fitted.long-fitted.short)
    inputs["recent"] = fitted.baseUp
    if not np.isfinite(inputs.to_numpy()).all():
        raise ValueError("Incomplete forecasts")
    p, w = combine(inputs, d.move.loc[t])
    quality = fitted.long.where(p>.5, fitted.short)
    # Fix one 90th percentile filter on 2023. Never choose a threshold from test performance.
    calibration = (t+H < START)
    assert calibration.sum() >= 500
    limit = float(quality[calibration].quantile(.90))
    corrected, stable = recenter(p,d.move.loc[t],fitted)
    result = pd.DataFrame(dict(rotation=p, quality=quality, costGate=quality.ge(limit),
                               corrected=corrected, stable=stable,
                               majority=fitted.baseUp.gt(.5)),index=t)
    return result, dict(threshold=limit,calibration=int(calibration.sum()),
                        lastWeights=dict(zip(inputs.columns,w[-1].tolist())))


def score(g, key):
    active = g.move.ne(0)
    calls = g[key]>.5
    inc = g.move.gt(0)
    hit = calls.eq(inc) & active
    pnl = np.where(calls,g.long,g.short)
    n = int(active.sum())
    up = int(inc.sum())
    uphit = int((inc & hit).sum())
    dnhit = int((~inc & hit).sum())
    return dict(n=n,hits=int(hit.sum()),up=up,callsUp=int((calls & active).sum()),upHits=uphit,
                downHits=dnhit,balanced=.5*(uphit/up+dnhit/(n-up)) if 0<up<n else None,
                brier=float(((g.loc[active,key]-inc[active].astype(float))**2).mean()) if n else None,
                trades=len(g),wins=int((pnl>0).sum()),meanBP=float(pnl.mean()) if len(g) else None,
                stressBP=float(pnl.mean()-1) if len(g) else None)


def compare(g):
    active = g.loc[g.move.ne(0)]
    r = {k:score(g,k) for k in ("rotation","hybrid","majority")}
    r["weeks"] = int(active.index.to_period("W").nunique())
    r["interval"] = None
    r["lift"] = None
    if r["weeks"]>=8:
        hit = (active.rotation>.5)==(active.move>0)
        other = (active.hybrid>.5)==(active.move>0)
        # Paired bootstrap of whole calendar weeks, retaining different week sizes.
        sums = pd.DataFrame(dict(n=1,hit=hit.astype(int),base=other.astype(int))).groupby(
            active.index.to_period("W")).sum().to_numpy()
        idx = np.random.default_rng(725).integers(len(sums),size=(2000,len(sums)))
        n,a,b = sums[idx].sum(axis=1).T
        r["interval"] = np.quantile(a/n,[.025,.975]).tolist()
        r["lift"] = np.quantile((a-b)/n,[.025,.975]).tolist()
    return r


def adjusted_audit(frame):
    # Preserve the two original arms and the exact old filter for the paired table.
    adjusted = frame.assign(rotation=frame.corrected, costGate=frame.stable)
    result = audit(adjusted)
    result["fixedCost"] = compare(adjusted[frame.costGate])
    return result


def audit(frame):
    r = dict(all=compare(frame),selected=compare(frame[frame.chosen]),cost=compare(frame[frame.costGate]))
    a, c = r["all"]["rotation"], r["cost"]
    s, b, m = (c[k] for k in ("rotation","hybrid","majority"))
    r["coverage"] = s["n"]/a["n"] if a["n"] else 0
    r["criteria"] = dict(target=s["n"]>0 and 10*s["hits"]>=7*s["n"],size=s["n"]>=100,
        coverage=r["coverage"]>=.05,weeks=c["weeks"]>=8,
        aboveControls=s["hits"]>max(b["hits"],m["hits"]),
        positive=bool(s["trades"] and s["meanBP"]>max(0,b["meanBP"],m["meanBP"])),
        paired=c["lift"] is not None and c["lift"][0]>0)
    r["passes"] = all(r["criteria"].values())
    r["annual"] = {str(k):{name:score(v,"rotation") for name,v in
        (("all",g),("selected",g[g.chosen]),("cost",g[g.costGate]))}
        for k,g in frame.groupby(frame.index.year)}
    return r
