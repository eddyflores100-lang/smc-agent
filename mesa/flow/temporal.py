"""One-hour direction, per asset. Exploratory research on closed Binance spot bars.

2023–24 trains base models. Jan–Jun 2025 trains a separate correctness filter.
Jul–Dec 2025 fixes all three thresholds. No test-set tuning or deployment.
"""
import json
import subprocess
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone

import numpy as np
from sklearn.linear_model import LogisticRegression
from sklearn.preprocessing import StandardScaler


WINDOW = 12
HOUR = 3600
EPOCHS = 4
PERIODS = ('total', 'weekend', 'december')
MODELS = ('conv', 'transformer', 'gated')
REGIMES = ('range', 'trend', 'shock')


def utc(year, month=1, day=1):
    return int(datetime(year, month, day, tzinfo=timezone.utc).timestamp())


def load(symbol):
    from study import MONTHS, DAYS, HERE, raw
    dates = MONTHS + DAYS
    with ThreadPoolExecutor(4) as pool:
        files = list(pool.map(raw, [(symbol, date) for date in dates]))
    missing = [date for date, data in zip(dates, files) if not data]
    if missing:
        raise ValueError(f'{symbol} missing archives {missing}')
    proc = subprocess.run(['node', str(HERE / 'features.mjs')], input='\n'.join(files),
                          capture_output=True, text=True, check=True)
    a = np.array([json.loads(row) for row in proc.stdout.splitlines()])
    assert a.shape[1] == 20 and np.isfinite(a).all() and np.all(a[:, 1] > 0)
    print('VERIFIED', symbol, len(files), 'archives', len(a), 'feature rows', flush=True)
    return a


def origins(times):
    assert np.all(np.diff(times) > 0) and np.all(times % HOUR == 0)
    ends = np.arange(WINDOW - 1, len(times) - 1)
    valid = (times[ends] - times[ends - WINDOW + 1] == (WINDOW - 1) * HOUR)
    valid &= times[ends + 1] == times[ends] + HOUR
    ends = ends[valid]
    ix = ends[:, None] + np.arange(1 - WINDOW, 1)
    assert np.all(np.diff(times[ix], axis=1) == HOUR)
    return ends, ix


def phases(t):
    # The next close must belong to the same block as the decision.
    bounds = [utc(2023), utc(2025), utc(2025, 7), utc(2026), utc(2026, 12), utc(2026, 12, 19)]
    parts = [(t >= lo) & (t + HOUR < hi) for lo, hi in zip(bounds, bounds[1:])]
    assert all(t[a].max() + HOUR < t[b].min() for a, b in zip(parts, parts[1:]))
    return parts


def neural(features, y, fit, seed):
    import torch
    from torch import nn

    torch.set_num_threads(1)
    torch.use_deterministic_algorithms(True)
    torch.manual_seed(seed)
    x = torch.from_numpy(np.ascontiguousarray(features, dtype=np.float32))
    target = torch.from_numpy((y > 0).astype(np.float32))
    train = torch.from_numpy(np.flatnonzero(fit))
    channels = x.shape[2]

    class CausalEncoder(nn.Module):
        def __init__(self):
            super().__init__()
            self.proj = nn.Linear(channels, 16)
            self.position = nn.Parameter(torch.randn(1, WINDOW, 16) * .02)
            self.layer = nn.TransformerEncoderLayer(
                d_model=16, nhead=2, dim_feedforward=32, dropout=.10,
                activation='gelu', batch_first=True)
            self.head = nn.Linear(16, 1)
            self.register_buffer('mask', torch.ones(WINDOW, WINDOW, dtype=torch.bool).triu(1))

        def forward(self, batch):
            hidden = self.layer(self.proj(batch) + self.position, src_mask=self.mask)
            return self.head(hidden[:, -1])

    # Valid convolutions over complete trailing windows. No padding after the decision.
    conv = nn.Sequential(nn.Conv1d(channels, 24, 3), nn.GELU(),
                         nn.Conv1d(24, 16, 3, dilation=2), nn.GELU(),
                         nn.Conv1d(16, 12, 3, dilation=2), nn.GELU(),
                         nn.AdaptiveAvgPool1d(1), nn.Flatten(), nn.Linear(12, 1))

    def train_one(model, data):
        optimizer = torch.optim.AdamW(model.parameters(), lr=.002, weight_decay=.01)
        loss = nn.BCEWithLogitsLoss()
        model.train()
        for _ in range(EPOCHS):
            order = train[torch.randperm(len(train))]
            for idx in order.split(384):
                optimizer.zero_grad(set_to_none=True)
                error = loss(model(data[idx]).squeeze(-1), target[idx])
                error.backward()
                torch.nn.utils.clip_grad_norm_(model.parameters(), 1.)
                optimizer.step()
        model.eval()
        with torch.inference_mode():
            probs = torch.cat([model(batch).squeeze(-1).sigmoid() for batch in data.split(512)])
        assert torch.isfinite(probs).all()
        return probs.numpy().astype(float)

    return train_one(conv, x.transpose(1, 2).contiguous()), train_one(CausalEncoder(), x)


def classify(x, y, fit, regularization):
    z = StandardScaler().fit(x[fit]).transform(x).clip(-4, 4)
    model = LogisticRegression(C=regularization, solver='lbfgs', max_iter=500)
    return model.fit(z[fit], y[fit]).predict_proba(z)[:, 1]


def signals(a, seed):
    ends, ix = origins(a[:, 0])
    t = a[ends, 0].astype(np.int64)
    y = np.sign(a[ends + 1, 1] - a[ends, 1])
    train, meta, tune, test, dec = phases(t)
    train &= y != 0
    meta &= y != 0
    assert min(train.sum(), meta.sum(), tune.sum(), test.sum()) > 3000 and dec.sum() > 350
    features = a[:, 2:]
    x = features[ends]
    scale = StandardScaler().fit(x[train])
    z = scale.transform(features).clip(-4, 4)
    # Same ten price and clock features, regularization and scaling as study.py.
    price_p = classify(x[:, :10], y > 0, train, .001)
    price = np.where(price_p >= .5, 1, -1)
    conv, transformer = neural(z[ix], y, train, seed)
    blend = (conv + transformer) / 2
    side = np.sign(blend - .5)
    # Regime boundaries are fixed using training inputs only. The filter learns
    # which blended calls were correct in the subsequent six months.
    trend = np.abs(x[:, 4]) / np.maximum(x[:, 7] * np.sqrt(24.), 1e-6)
    regime = np.where(x[:, 5] >= np.quantile(x[train, 5], .90), 2,
                      np.where(trend >= np.quantile(trend[train], .65), 1, 0))
    confidence = np.abs(blend - .5)
    gate_x = np.column_stack([confidence, np.abs(conv - transformer),
                              side * (price_p - .5), side * x[:, 10], x[:, 13],
                              regime == 1, regime == 2, confidence * (regime == 1),
                              confidence * (regime == 2)])
    quality = classify(gate_x, side == y, meta & (side != 0), .01)
    estimators = {'conv': (conv, np.abs(conv - .5)),
                  'transformer': (transformer, np.abs(transformer - .5)),
                  'gated': (blend, quality)}
    choices = {}
    for label, (p, score) in estimators.items():
        # Thresholds use all calibration inputs including those followed by flat prices.
        cut = float(np.quantile(score[tune], .90))
        choices[label] = (np.sign(p - .5), score >= cut, cut)
    return t, y, price, regime, choices, test, dec


def counts(mask, y, price, choice):
    direction, passed, _ = choice
    live = mask & (y != 0)
    scored = live & passed & (direction != 0)
    success = direction == y
    reference = price == y
    both = live & (direction != 0)
    pieces = dict(hours=live, flat=mask & (y == 0), n=scored, hits=scored & success,
                  priceHits=scored & reference, up=scored & (y > 0),
                  differences=scored & (direction != price), callsUp=scored & (direction > 0),
                  allN=both, allHits=both & success, allPriceHits=both & reference)
    return {k: int(v.sum()) for k, v in pieces.items()}


def summarize(rows):
    r = {key: sum(row[key] for row in rows) for key in rows[0]}
    n, hits, up = r['n'], r['hits'], r['up']
    r.update(majority=max(up, n - up), errors=n - hits, abstain=r['hours'] - n,
             coverage=round(n / r['hours'], 6) if r['hours'] else None)
    assert 0 <= hits <= n <= r['allN'] <= r['hours']
    assert 0 <= r['priceHits'] <= n and abs(hits - r['priceHits']) <= r['differences']
    return r


def emit(kind, symbol, data):
    print(kind, symbol, json.dumps(data, separators=(',', ':'), allow_nan=False), flush=True)


def main():
    from study import PAIRS
    all_rows, by_regime = [], []
    for i, symbol in enumerate(PAIRS):
        t, y, price, regime, choices, test, dec = signals(load(symbol), 4242 + i)
        weekend = np.isin((t // 86400 + 3) % 7, [5, 6])
        sections = dict(total=test, weekend=test & weekend, december=dec)
        result = {k: {m: counts(mask, y, price, choices[m]) for m in MODELS}
                  for k, mask in sections.items()}
        diagnostics = {name: counts(test & (regime == j), y, price, choices['gated'])
                       for j, name in enumerate(REGIMES)}
        for key, value in result['total']['gated'].items():
            assert value == sum(r[key] for r in diagnostics.values())
        all_rows.append(result)
        by_regime.append(diagnostics)
        emit('CUTS', symbol, {m: choices[m][2] for m in MODELS})
        emit('TEMPORAL', symbol, {p: {m: summarize([result[p][m]]) for m in MODELS} for p in PERIODS})
        emit('REGIME', symbol, {g: summarize([diagnostics[g]]) for g in REGIMES})
    emit('TEMPORAL', 'ALL', {p: {m: summarize([r[p][m] for r in all_rows]) for m in MODELS}
                             for p in PERIODS})
    emit('REGIME', 'ALL', {g: summarize([r[g] for r in by_regime]) for g in REGIMES})


if __name__ == '__main__':
    main()
