"""Small CPU networks with a chronological calibration split and JSON-only export."""
import numpy as np
import torch
from torch import nn
from sklearn.linear_model import LogisticRegression


class Temporal(nn.Module):
    def __init__(self):
        super().__init__()
        self.kernel = nn.Linear(30, 12)
        self.readout = nn.Linear(24, 1)
        self.drop = nn.Dropout(.25)

    def forward(self, x):
        # Convolve over the last seven continuous observations with a shared kernel.
        w = torch.cat((x[:, 1:-2], x[:, 2:-1], x[:, 3:]), dim=2)
        h = torch.tanh(self.kernel(w))
        return self.readout(self.drop(torch.cat((h.mean(dim=1), h[:, -1]), dim=1))).flatten()


class Dense(nn.Module):
    def __init__(self):
        super().__init__()
        self.body = nn.Sequential(nn.Linear(10, 16), nn.Tanh(), nn.Dropout(.2),
                                  nn.Linear(16, 8), nn.Tanh(), nn.Linear(8, 1))

    def forward(self, x):
        return self.body(x[:, -1]).flatten()


def describe(scores, rets):
    active = rets != 0
    y = rets[active] > 0
    q = scores[active]
    above = q > .5
    tp, tn = int((above & y).sum()), int((~above & ~y).sum())
    recall = float((tp/y.sum()+tn/(~y).sum())/2) if y.any() and (~y).any() else None
    return dict(hits=tp+tn, n=len(q), brier=float(np.mean((q-y)**2)), up=int(y.sum()),
                upCalls=int(above.sum()), correctUp=tp, correctDown=tn, balanced=recall)


def fit_trial(seq, rets, n, times, pool, fee):
    """Supervised folds are disjoint. Do not train on ties or on a crossing target."""
    boundary = int(n*.75)
    learn = np.flatnonzero((np.arange(len(rets)) < boundary) & (rets != 0) &
                           (times+3600 < times[boundary]))
    cal = np.flatnonzero((np.arange(len(rets)) >= boundary) & (np.arange(len(rets)) < n) &
                         (times+3600 < times[n]) & (rets != 0))
    assert len(learn) > 260 and len(cal) >= 70 and len(pool) == len(seq)-n
    assert times[learn[-1]]+3600 < times[cal[0]] and times[cal[-1]]+3600 < times[n]
    target = torch.tensor(rets > 0, dtype=torch.float32)
    tensor = torch.from_numpy(seq)
    votes = {}
    params = {}
    for j, (name, factory) in enumerate((("Dense", Dense), ("Conv", Temporal))):
        torch.manual_seed(810+j)
        net = factory()
        opt = torch.optim.AdamW(net.parameters(), lr=.003, weight_decay=.03)
        ids = torch.tensor(learn)
        for _ in range(6):
            for ix in ids[torch.randperm(len(ids))].split(128):
                opt.zero_grad(set_to_none=True)
                loss = nn.functional.binary_cross_entropy_with_logits(net(tensor[ix]), target[ix])
                loss.backward()
                opt.step()
        net.eval()
        with torch.no_grad():
            votes[name] = torch.sigmoid(net(tensor)).numpy().astype(float)
        params[name] = [p.detach().tolist() for p in net.parameters()]
    logit = LogisticRegression(C=.003, max_iter=200).fit(seq[learn, -1], rets[learn] > 0)
    votes["Logit"] = logit.predict_proba(seq[:, -1])[:, 1]
    params["Logit"] = [logit.coef_[0].tolist(), float(logit.intercept_[0])]
    # Partial pooling shrinks hourly frequencies toward 1/2.
    hour = ((times // 3600) % 24).astype(int)
    freq = []
    for h in range(24):
        ix = learn[hour[learn] == h]
        freq.append(float(((rets[ix] > 0).sum()+50)/(len(ix)+100)))
    params["Session"] = freq
    votes["Session"] = np.array(freq)[hour]
    z = np.column_stack(list(votes.values())) - .5
    # The second head measures directional discrimination with equal class weights.
    # It is a diagnostic score, never a calibrated market probability.
    for key, weight in (("Blend", None), ("Balanced", "balanced")):
        meta = LogisticRegression(C=1, class_weight=weight, max_iter=200).fit(z[cal], rets[cal] > 0)
        params[key] = [meta.coef_[0].tolist(), float(meta.intercept_[0])]
        votes[key] = meta.predict_proba(z)[:, 1]
    out = {k: p[n:] for k,p in votes.items()}
    r = rets[n:]
    test = {k: describe(p, r) for k,p in out.items()}
    test["Pool"] = describe(pool, r)
    use = np.abs(out["Blend"]-.5) >= .05
    bp = np.sign(out["Blend"][use]-.5)*r[use]*10000-fee
    assert all(np.isfinite(p).all() for p in out.values())
    return dict(v=1, fit=len(learn), calibration=len(cal), params=params, test=test,
                selected=int(use.sum()), netBP=float(bp.mean()) if len(bp) else None), out
