"""Locked comparators for one-hour XAU/USD spot. No live promotion and no orders."""
import json
import os
import sys
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
import numpy as np
import pandas as pd
from sklearn.linear_model import LogisticRegression
from sklearn.preprocessing import StandardScaler

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "neural"))
from walk import (study_month, H, START, STOP, OUT, direction, meta, transform, train_year,
                  stack, check_causality, probability, summary, simulate, interval)


from forward import sessions
from weekly import archived
import rotation


def events(index):
    # Actual release instants only. No revisions or scheduled surprises as predictors.
    table = pd.read_csv(Path(__file__).with_name("release-times.csv"))
    released = pd.to_datetime(table.timestamp, unit="s", utc=True)
    times = released.dt.tz_convert("America/New_York").dt.tz_localize(None).sort_values()
    assert times.is_unique and times.notna().all()
    pos = times.searchsorted(index, side="left") - 1
    age = (index-times.to_numpy()[np.maximum(0, pos)]) / H
    return (pos >= 0) & (age > 0) & (age <= 4)


def context(x, oof):
    # Every feature is available at the forecast origin.
    m = x.loc[oof.index]
    f = (oof - .5).copy()
    f["hour"] = m.hour
    f["cluster"] = oof.mean(axis=1)-.5
    f["disagreement"] = oof.std(axis=1)
    f["news"] = events(m.index).astype(float)
    f["phase"] = np.sin(m.hour*np.pi/12)
    f["vol"] = np.log1p(m.vol60)
    f["spread"] = m.spread / m.range60.clip(lower=.1)
    f["momentum"] = m.move60 / m.range60.clip(lower=.1)
    f["reversal"] = m.pos15-.5
    f["pressure"] = m.pressure60
    f["liquidity"] = m.nonzero/60
    f["sessionShift"] = m.london-m.hour
    for k in ["news","vol","phase","spread","momentum","disagreement"]:
        f["vote_"+k] = f.cluster*f[k]
    for n in (1, 5, 20):
        f["trend"+str(n)] = m.move60.rolling(16*n,min_periods=1).mean()
    return f.clip(-10, 30)


def recalibrate(f, d, base):
    # Refit every month. All inputs to the second stage are held-out expert predictions.
    y = d.move.reindex(f.index)
    pieces = []
    for month in pd.period_range("2023-01", "2026-10", freq="M"):
        cut = month.start_time
        test = (f.index >= cut) & ((f.index < (month+1).start_time) | (cut == STOP))
        if not test.any():
            continue
        train = (f.index+H < cut) & (f.index >= cut-pd.DateOffset(years=4)) & y.notna() & y.ne(0)
        assert f.index[train].max()+H < f.index[test].min()
        scale = StandardScaler().fit(f[train])
        a = np.clip(scale.transform(f[train]), -4, 4)
        b = np.clip(scale.transform(f[test]), -4, 4)
        weights = np.exp2(-((cut-f.index[train]).days.to_numpy()/730))
        lr = LogisticRegression(C=.0004, max_iter=250).fit(a,y[train]>0,sample_weight=weights)
        p = pd.Series(lr.predict_proba(b)[:,1],index=f.index[test])
        # Shrink the monthly forecast toward the calibrated annual stack.
        pieces.append(.6*p + .4*base.loc[p.index])
    return pd.concat(pieces)


def grade(t, col):
    z = probability(t, t[col])
    s = summary(z)
    active = z[z.move!=0]
    s["callsUp"] = int(active.p.gt(.5).sum())
    s["upRight"] = int((active.p.gt(.5) & active.move.gt(0)).sum())
    s["sim"] = simulate(z)
    return s


def paired(g):
    active = g[g.move!=0]
    out = {key:grade(g,key) for key in ("prior","neural","adaptive")}
    out["hybrid"] = grade(g,"hybrid")
    out["n"] = len(active)
    out["flat"] = len(g)-len(active)
    out["up"] = int(active.move.gt(0).sum())
    if len(active):
        old = active.prior.gt(.5)==active.move.gt(0)
        new = active.adaptive.gt(.5)==active.move.gt(0)
        out["gained"] = int((new & ~old).sum())
        out["lost"] = int((old & ~new).sum())
        assert out["adaptive"]["hits"]-out["prior"]["hits"] == out["gained"]-out["lost"]
    return out


def report(t):
    selected = t[t.chosen]
    # A secondary fixed abstention rule. Never replace the 690-case denominator.
    guarded = selected[selected.agree & ~selected.news & selected.liquid]
    active = t[t.move.ne(0)]
    ci = interval(active.assign(correct=active.adaptive.gt(.5)==active.move.gt(0),
                                baseOK=active.prior.gt(.5)==active.move.gt(0))) if len(active)>640 else [None]*3
    hybrid = interval(active.assign(correct=active.hybrid.gt(.5)==active.move.gt(0),
                                    baseOK=active.prior.gt(.5)==active.move.gt(0))) if len(active)>640 else [None]*3
    return dict(hybridLift=hybrid[1],hybridVsUp=hybrid[2],first=str(t.index[0].date()),last=str(t.index[-1].date()),
                all=paired(t),selected=paired(selected),guarded=paired(guarded),
                interval=ci[0],lift=ci[1],liftUp=ci[2],
                monthly={str(k):paired(g) for k,g in selected.groupby(selected.index.to_period("M"))})


def main():
    from test_rotation import test_chronology
    from test_weekly import test_archive
    test_chronology()
    test_archive()
    check_causality()
    keys = [(y,m) for y in range(2010,2027) for m in range(1,13) if (y,m)<=(2026,10)]
    with ThreadPoolExecutor(5) as pool:
        data = list(pool.map(study_month,keys))
    assert sum(t[2] for t in data[:-1])==8771002
    details = None
    try:
        from gold import minute_side, quote_features
        followup, details = archived(minute_side,quote_features)
        status = "verified_weekly"
    except (OSError, ValueError, EOFError) as exc:
        print("Weekly archive rejected", type(exc).__name__, str(exc)[:160], flush=True)
        followup, status = sessions()
    data.extend(followup)
    x = pd.concat([t[0] for t in data])
    d = pd.concat([t[1] for t in data])
    experts = direction(x,d)
    old,_ = meta(x,d,experts)
    v = transform(x)
    nets = pd.concat([train_year(v,d,y) for y in range(2019,2027)])
    oof = experts.loc[nets.index].join(nets)
    nn = stack(oof,d)
    f = context(x,oof)
    adaptive = recalibrate(f,d,nn)
    # Reverse every outcome not yet known at the October cutoff.
    changed = d.copy()
    changed.loc[changed.index+H>=STOP,"move"] *= -1
    assert recalibrate(f,changed,nn).equals(adaptive)
    assert np.isfinite(adaptive).all()
    frame = d.loc[adaptive.index].copy()
    frame["prior"] = old.p
    frame["neural"] = nn
    frame["adaptive"] = adaptive
    frame["chosen"] = old.selected
    # Fixed routing before the additional cohort. No future outcome can select a method.
    frame["hybrid"] = frame.prior.where(frame.chosen,frame.adaptive)
    context_z = rotation.features(x, oof, f.news)
    candidate, settings = rotation.forecast(context_z, d, frame)
    # Neither the calibration quantile nor an earlier weight can see a future outcome.
    revised = d.copy()
    revised.loc[revised.index+H>=START,["move","long","short"]] *= -1
    alt, checks = rotation.forecast(context_z, revised, frame)
    assert settings["threshold"]==checks["threshold"]
    pd.testing.assert_frame_equal(candidate.loc[:START],alt.loc[:START])
    assert candidate.index.equals(frame.index) and candidate.notna().all(axis=None)
    frame = frame.join(candidate)
    frame["agree"] = (frame.prior>.5)==(frame.adaptive>.5)
    frame["news"] = f.news.eq(1)
    # Use the pre-2024 distribution only to flag unusually high spread relative to range.
    limit = float(f.spread[f.index<START].quantile(.75))
    frame["liquid"] = f.spread<=limit
    frame = frame.dropna(subset=["move","long","short","prior","neural","adaptive"])
    past = frame[(frame.index>=START)&(frame.index+H<STOP)]
    november = pd.Timestamp("2026-11-01")
    october = frame[(frame.index>=STOP) & (frame.index<november)]
    extension = frame[frame.index>=november]
    r = report(past)
    assert r["selected"]["hybrid"] == r["selected"]["prior"]
    assert r["all"]["adaptive"]["hits"]==5798
    assert r["all"]["hybrid"]["hits"]==5802 and r["selected"]["hybrid"]["hits"]==372
    assert (r["all"]["n"],r["all"]["prior"]["hits"],r["all"]["neural"]["hits"]) == (11320,5754,5768)
    assert (r["selected"]["n"],r["selected"]["prior"]["hits"],r["selected"]["neural"]["hits"]) == (690,372,371)
    assert len(october)>100 and october.index.min()>=STOP
    # Export forecast probabilities and outcome labels, never quotes or trading instructions.
    rounds = past[past.chosen & past.move.ne(0)]
    samples = [[int(t.tz_localize("America/New_York").timestamp()),
                *[int(round(1e6*row[k])) for k in ("prior","neural","adaptive")],
                int(row.move>0),int(row.liquid),int(row.news)]
               for t,row in rounds.iterrows()]
    for i,k in enumerate(("prior","neural","adaptive"),1):
        assert sum((r[i]>500000)==r[4] for r in samples)==r["selected"][k]["hits"]
    out = dict(version=1,commit=os.environ.get("GITHUB_SHA"),run=int(os.getenv("GITHUB_RUN_ID",0)),
               mode="simulation",core=r,extension=report(october),examples=samples,friction=limit,
               archive=details,directStatus=status,forward=report(extension) if len(extension)>100 else None)
    out["rotation"] = dict(version=1,settings=settings,core=rotation.audit(past),
        october=rotation.audit(october),forward=rotation.audit(extension) if len(extension)>100 else None)
    out["corrected"] = dict(version=1,core=rotation.adjusted_audit(past),
        october=rotation.adjusted_audit(october),
        forward=rotation.adjusted_audit(extension) if len(extension)>100 else None)
    print("RECENTERED",out["corrected"]["core"]["selected"],out["corrected"]["core"]["cost"])
    if len(extension)>100:
        out["corrected"]["months"] = {str(m):rotation.adjusted_audit(g) for m,g in
            extension.groupby(extension.index.to_period("M"))}
        out["rotation"]["months"] = {str(m):rotation.audit(g) for m,g in
            extension.groupby(extension.index.to_period("M"))}
        print("ADDITIONAL SAMPLE",out["rotation"]["forward"]["all"],details)
    for key in ("all","selected"):
        c = out["rotation"]["core"][key]
        assert c["hybrid"]["hits"]==r[key]["hybrid"]["hits"]
        assert c["rotation"]["n"]==r[key]["n"]
        assert c["hybrid"]["meanBP"]==r[key]["hybrid"]["sim"]["averageBP"]
        print("SAME WINDOWS", key, c)
    print("COST FILTER", out["rotation"]["core"]["cost"], out["rotation"]["core"]["criteria"])
    print("OCTOBER", out["rotation"]["october"]["all"], "DIRECT", status)
    (OUT/"paired.json").write_text(json.dumps(out,allow_nan=False,separators=(",",":")))


if __name__ == "__main__":
    main()
