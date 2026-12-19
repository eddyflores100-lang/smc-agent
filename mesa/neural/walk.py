"""Causal neural challengers. One-hour spot only. No execution or live credentials."""
import hashlib
import json
import os
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
import pandas as pd
import torch
from torch import nn
from sklearn.linear_model import LogisticRegression
from sklearn.preprocessing import StandardScaler

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "hourly"))
from gold import study_month, direction, meta, summary, price, H, START, STOP, OUT

torch.set_num_threads(1)
torch.use_deterministic_algorithms(True)
AUDIT = Path("outputs-neural")
AUDIT.mkdir(exist_ok=True)
STEPS = 8
SEED = 7319


class Temporal(nn.Module):
    """Valid dilated convolutions cover exactly eight past/current observations."""
    def __init__(self, cols):
        super().__init__()
        self.conv = nn.Sequential(
            nn.Conv1d(cols, 16, 2), nn.SiLU(), nn.Dropout(.2),
            nn.Conv1d(16, 12, 2, dilation=2), nn.SiLU(), nn.Dropout(.2),
            nn.Conv1d(12, 8, 2, dilation=4), nn.SiLU(), nn.Flatten(),
            nn.Linear(8, 1))

    def forward(self, seq):
        return self.conv(seq.transpose(1, 2)).flatten()


class Dense(nn.Module):
    def __init__(self, cols):
        super().__init__()
        self.net = nn.Sequential(nn.Linear(cols, 24), nn.Tanh(), nn.Dropout(.25),
                                 nn.Linear(24, 8), nn.Tanh(), nn.Linear(8, 1))

    def forward(self, seq):
        return self.net(seq[:, -1]).flatten()


def transform(x):
    v = x.copy()
    # Market closures and missing hours break a sequence. Pad with zero after scaling.
    for k in (5, 15, 60, 180):
        v["shock"+str(k)] = v["move"+str(k)] / (v["vol"+str(k)].clip(lower=.01)*np.sqrt(k))
        v["friction"+str(k)] = v["spread"+str(k)] / v["range"+str(k)].clip(lower=.01)
    for key, period in (("hour", 24), ("weekday", 5)):
        v[key+"Cos"] = np.cos(v[key]*2*np.pi/period)
        v[key+"Sin"] = np.sin(v[key]*2*np.pi/period)
    return v


def windows(v, train):
    scale = StandardScaler().fit(v[train])
    z = np.clip(scale.transform(v), -5, 5).astype("float32")
    seq = np.zeros((len(z), STEPS, z.shape[1]+1), dtype="float32")
    idx = v.index
    for lag in range(STEPS):
        active = (idx[lag:] - idx[:len(idx)-lag]) == H*lag
        pos = np.flatnonzero(active)+lag
        seq[pos, STEPS-lag-1, :-1] = z[pos-lag]
        seq[pos, STEPS-lag-1, -1] = 1
    return torch.from_numpy(seq), scale


def train_year(v, d, year, save=False, epochs=5):
    start = pd.Timestamp(year, 1, 1)
    learn = ((v.index >= pd.Timestamp(year-6, 1, 1)) & (v.index+H < start)
             & d.move.notna().values & d.move.ne(0).values)
    test = v.index.year == year
    assert v.index[learn].max()+H < v.index[test].min()
    seq, scale = windows(v, learn)
    target = torch.tensor((d.move.values > 0).astype("float32"))
    prob = pd.DataFrame(index=v.index[test])
    for j, (name, model) in enumerate((("MLP", Dense), ("TCN", Temporal))):
        torch.manual_seed(SEED+year*10+j)
        net = model(seq.shape[-1])
        opt = torch.optim.AdamW(net.parameters(), lr=.002, weight_decay=.04)
        idx = torch.as_tensor(np.flatnonzero(learn))
        for epoch in range(epochs):
            net.train()
            for batch in idx[torch.randperm(len(idx))].split(256):
                opt.zero_grad(set_to_none=True)
                loss = nn.functional.binary_cross_entropy_with_logits(net(seq[batch]), target[batch])
                loss.backward()
                nn.utils.clip_grad_norm_(net.parameters(), 1.)
                opt.step()
        net.eval()
        with torch.no_grad():
            prob[name] = torch.sigmoid(net(seq[test])).numpy().astype(float)
        if save:
            torch.save(dict(weights=net.state_dict(), columns=list(v.columns),
                            mean=scale.mean_.tolist(), scale=scale.scale_.tolist(), steps=STEPS,
                            cutoff=str(v.index[learn].max())), AUDIT / (name+str(year)+".pt"))
    return prob


def stack(oof, d):
    # Fit only on predictions generated outside each expert's training year.
    y = d.loc[oof.index, "move"]
    parts = []
    for year in range(2023, 2027):
        cut = pd.Timestamp(year, 1, 1)
        tr = (oof.index+H < cut) & (oof.index >= pd.Timestamp(year-5, 1, 1)) & y.notna() & y.ne(0)
        te = oof.index.year == year
        assert oof.index[tr].max()+H < oof.index[te].min()
        fit = LogisticRegression(C=.5, max_iter=250).fit(oof[tr]-.5, y[tr] > 0)
        parts.append(pd.Series(fit.predict_proba(oof[te]-.5)[:, 1], index=oof.index[te]))
    return pd.concat(parts)


def probability(d, p):
    out = d.loc[p.index].copy()
    out["p"] = p
    out["correct"] = (out.p > .5) == (out.move > 0)
    return out


def interval(z):
    base = z.baseOK.astype(float).to_numpy()
    hits = z.correct.astype(float).to_numpy()
    up = z.move.gt(0).astype(float).to_numpy()
    values = np.stack((hits, hits-base, hits-up), axis=1)
    rng = np.random.default_rng(SEED)
    samples = []
    for _ in range(2000):
        first = rng.integers(len(z), size=((len(z)+319)//320, 1))
        rows = ((first+np.arange(320)) % len(z)).ravel()[:len(z)]
        samples.append(values[rows].mean(axis=0))
    return np.quantile(samples, [.025, .975], axis=0).T.tolist()


def simulate(z):
    r = np.where(z.p > .5, z.long, z.short)
    return dict(n=len(r), win=int((r>0).sum()), averageBP=float(r.mean()) if len(r) else None)


def check_causality():
    idx = pd.date_range("2022-12-20", periods=600, freq="h").delete(12)
    rng = np.random.default_rng(12)
    v = pd.DataFrame(rng.normal(size=(len(idx), 5)), index=idx)
    d = pd.DataFrame(dict(move=rng.normal(size=len(idx))), index=idx)
    before = train_year(v, d, 2023, epochs=1)
    d.loc[d.index+H >= pd.Timestamp("2023-01-01"), "move"] *= -1
    v.iloc[-20:] *= -100
    after = train_year(v, d, 2023, epochs=1)
    assert before.iloc[:-20].equals(after.iloc[:-20])
    assert not windows(v, idx.year == 2022)[0][12, :-1].any()


def main():
    check_causality()
    keys = [(y, m) for y in range(2010, 2027) for m in range(1, 13) if (y, m) <= (2026, 9)]
    with ThreadPoolExecutor(5) as pool:
        data = list(pool.map(study_month, keys))
    x = pd.concat([a[0] for a in data])
    d = pd.concat([a[1] for a in data])
    minutes = sum(a[2] for a in data)
    assert minutes == 8771002 and x.index.equals(d.index)
    print("Aligned minute pairs", minutes, "hourly features", x.shape)
    experts = direction(x, d)
    old, _ = meta(x, d, experts)
    v = transform(x)
    folds = []
    for year in range(2019, 2027):
        folds.append(train_year(v, d, year, save=year >= 2024))
        print("Neural fold", year, len(folds[-1]))
    nets = pd.concat(folds)
    oof = experts.loc[nets.index].join(nets)
    assert np.isfinite(oof.values).all()
    pred = stack(oof, d)
    changed = d.copy()
    changed.loc[changed.index+H >= START, "move"] *= -1
    changed_pred = stack(oof, changed)
    assert changed_pred.loc[:"2024"].equals(pred.loc[:"2024"])
    f = probability(d, pred)
    f["baseOK"] = old.correct.loc[f.index]
    f["old"] = old.p.loc[f.index]
    f["estimate"] = (2*f.p-1)*f.move.abs().shift(1).rolling(504, min_periods=400).median()
    f["netVote"] = nets.mean(axis=1).gt(.5).eq(f.p.gt(.5))
    threshold = float((f.p[f.index+H < START]-.5).abs().quantile(.90))
    f["selected"] = (f.p-.5).abs().ge(threshold) & f.netVote
    frame = f[(f.index >= START) & (f.index+H < STOP)]
    full = frame.dropna(subset=["move", "long", "short"])
    test = full[full.move != 0]
    assert len(full)==11346 and len(test)==11320 and test.baseOK.sum()==5754
    sel = full[full.selected]
    previous = old.loc[test.index]
    limits, lift, trend = interval(test)
    all_scores = summary(test)
    simulated = simulate(sel)
    past_filter = test[previous.selected]
    out = dict(schema=1, name="NeuralH1", sha=os.getenv("GITHUB_SHA"), run=int(os.getenv("GITHUB_RUN_ID", 0)),
        minutes=minutes, first=str(full.index[0].date()), last=str(full.index[-1].date()),
        rows=len(full), flat=len(full)-len(test), missing=len(frame)-len(full),
        all=all_scores, baseline=summary(previous), selected=summary(sel), simulation=simulated,
        oldFilter=summary(previous[previous.selected]), oldOnNew=summary(old.loc[sel.index]),
        newOnOld=summary(past_filter), threshold=threshold, interval=limits, lift=lift, liftUp=trend,
        price=price(full), over70=summary(test[(test.p-.5).abs()>=.2]),
        networks={k:summary(probability(d, nets.loc[test.index,k])) for k in nets},
        annual={str(y):dict(all=summary(g), previous=summary(old.loc[g.index]),
                    selected=summary(g[g.selected])) for y,g in full.groupby(full.index.year)},
        status="shadow")
    out["passes"] = bool(lift[0]>0 and trend[0]>0 and all_scores["brier"]<min(.25, out["baseline"]["brier"])
                         and simulated["n"]>=100 and simulated["averageBP"]>0)
    trace = full.join(nets).round(8)
    trace.to_csv(AUDIT/"predictions.csv.gz")
    out["traceHash"] = hashlib.sha256(trace.to_csv().encode()).hexdigest()
    print("RESULT", all_scores, out["selected"], simulated)
    (OUT/"neural.json").write_text(json.dumps(out, allow_nan=False, indent=2))


if __name__ == "__main__":
    main()
