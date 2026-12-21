"""Do USD-M perpetual data improve hourly spot direction at the same timestamps?

Research only. Inputs are complete at H. The reference move is between the
observed spot closes at H+5m and H+65m. Neither price enters the features.
A historical bar's timestamp is not evidence of actual network delivery time.
"""
import csv
import hashlib
import io
import json
import math
import time
import urllib.request
import zipfile
from bisect import bisect_right
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from urllib.error import HTTPError

import numpy as np
from sklearn.linear_model import LogisticRegression
from sklearn.preprocessing import StandardScaler

ROOT = 'https://data.binance.vision/data/'
PAIRS = ('BTCUSDT', 'ETHUSDT')
MONTHS = [f'{y}-{m:02d}' for y in range(2024, 2027) for m in range(1, 13) if (y, m) <= (2026, 11)]
SOURCES = {'spot': ('spot/monthly/klines', '5m'),
           'perp': ('futures/um/monthly/klines', '1h'),
           'premium': ('futures/um/monthly/premiumIndexKlines', '1h'),
           'funding': ('futures/um/monthly/fundingRate', '')}
H = 3600
DELAY = 300


def epoch(year, month=1):
    return int(datetime(year, month, 1, tzinfo=timezone.utc).timestamp())


def emit(label, name, obj):
    print(label, name, json.dumps(obj, allow_nan=False, separators=(',', ':')), flush=True)


def download(url):
    for attempt in range(3):
        try:
            with urllib.request.urlopen(url, timeout=25) as res:
                data = res.read(8_000_001)
                if len(data) > 8_000_000:
                    raise ValueError('oversize archive')
                return data
        except HTTPError as e:
            if e.code == 404:
                return None
            if attempt == 2:
                raise
        except OSError:
            if attempt == 2:
                raise
        time.sleep(2 ** attempt)


def batch(item):
    symbol, source, month = item
    root, interval = SOURCES[source]
    suffix = (interval + '/') if interval else ''
    base = f'{symbol}-{interval or "fundingRate"}-{month}'
    path = f'{ROOT}{root}/{symbol}/{suffix}{base}.zip'
    data = download(path)
    if data is None:
        return source, month, None
    checksum = download(path + '.CHECKSUM')
    if not checksum or hashlib.sha256(data).hexdigest() != checksum.decode().split()[0].lower():
        raise ValueError('checksum missing or invalid for ' + base)
    with zipfile.ZipFile(io.BytesIO(data)) as z:
        if z.namelist() != [base + '.csv'] or z.infolist()[0].file_size > 10_000_000:
            raise ValueError('unexpected archive content ' + base)
        text = z.read(base + '.csv').decode('utf-8-sig')
    return source, month, text


def parse(source, text, dest):
    """Retain observed amounts. No resampling across missing bars."""
    rejected = 0
    for i, row in enumerate(csv.reader(io.StringIO(text))):
        if not row:
            continue
        if i == 0 and not row[0].isdigit():
            continue
        start = int(row[0])
        unit = 1_000_000 if start >= 10**15 else 1_000
        if source == 'funding':
            key = start / unit
            interval, rate = float(row[1]), float(row[2])
            if not (0 < interval <= 24 and -1 < rate < 1):
                rejected += 1
                continue
            value = (rate, interval)
        else:
            period = 300 if source == 'spot' else H
            key = start // unit + period
            if start % (unit * period) or int(row[6]) != key * unit - 1:
                rejected += 1
                continue
            close = float(row[4])
            if source == 'premium':
                if not (-1 < close < 1):
                    rejected += 1
                    continue
                value = close
            else:
                cash, buy = float(row[7]), float(row[10])
                if not (math.isfinite(close) and close > 0 and math.isfinite(cash)
                        and 0 <= buy <= cash and cash > 0 and int(row[8]) > 0):
                    rejected += 1
                    continue
                value = (close, cash, buy)
        if key in dest:
            if dest[key] != value:
                raise ValueError(f'conflicting {source} records at {key}')
            rejected += 1
        else:
            dest[key] = value
    return rejected


def read(symbol):
    data = {k: {} for k in SOURCES}
    failures = {k: [] for k in SOURCES}
    rejected = {k: 0 for k in SOURCES}
    keys = [(symbol, k, m) for m in MONTHS for k in SOURCES]
    with ThreadPoolExecutor(max_workers=4) as pool:
        for k, m, text in pool.map(batch, keys):
            if text is None:
                failures[k].append(m)
            else:
                rejected[k] += parse(k, text, data[k])
    emit('ARCHIVES', symbol, {k: dict(verified=len(MONTHS)-len(failures[k]), missing=failures[k],
                                     rows=len(data[k]), rejected=rejected[k]) for k in SOURCES})
    if not all(len(v) >= 2000 for v in data.values()):
        raise ValueError(f'{symbol} insufficient verified market history')
    return data


def observations(data):
    spot, perp, premium, funding = (data[k] for k in ('spot','perp','premium','funding'))
    rates = sorted(funding)
    for t in sorted(perp):
        # Skip all missing periods and use a lagged, already settled funding rate.
        fi = bisect_right(rates, t - DELAY) - 1
        if fi < 0:
            continue
        rate, interval = funding[rates[fi]]
        if t - rates[fi] > interval * H + DELAY:
            continue
        try:
            past = [spot[t - i*300] for i in range(289)]
            futures = [perp[t - i*H] for i in range(24)]
            prem = [premium[t - i*H] for i in range(24)]
            entry = spot[t + DELAY][0]
            exit_ = spot[t + DELAY + H][0]
        except KeyError:
            continue
        # All lags back to t-24h are observed, including intermediate 5m closes.
        price = past[0][0]
        ret = [math.log(price / past[k][0]) * 10_000 for k in (1,3,12,48,144,288)]
        moves = [math.log(past[i][0]/past[i+1][0]) * 10_000 for i in range(288)]
        vol = math.sqrt(sum(x*x for x in moves) / len(moves))
        def pressure(seq):
            return 2 * sum(b[2] for b in seq) / sum(b[1] for b in seq) - 1
        def volume(seq, window):
            return math.log(24 * sum(b[1] for b in seq[:window]) / sum(b[1] for b in seq))
        angle = 2 * math.pi * ((t // H) % 24) / 24
        x = ret + [vol, max(map(abs,moves[:12])), pressure(past[:12]), pressure(past[:48]),
                   volume(past[:288],12), math.sin(angle), math.cos(angle)]
        basis = [math.log(futures[i][0] / past[i*12][0]) * 10_000 for i in (0,1)]
        extra = [basis[0],basis[0]-basis[1],pressure(futures[:1]),pressure(futures[:4]),
                 pressure(futures[:1])-pressure(past[:12]),volume(futures,1),prem[0],
                 prem[0]-prem[1],sum(prem)/24,rate,rate/interval,rate*ret[2]]
        yield t, x, extra, int(exit_ > entry) - int(exit_ < entry)


def fit(x, y, train):
    z = StandardScaler().fit(x[train]).transform(x).clip(-5, 5)
    model = LogisticRegression(C=.001, max_iter=400)
    return model.fit(z[train], y[train] > 0).predict_proba(z)[:,1]


def run(data):
    t, base, extra, y = map(np.asarray, zip(*observations(data)))
    def segment(start, stop):
        return (t >= start) & (t + DELAY + H < stop)
    learn = segment(epoch(2024), epoch(2025)) & (y != 0)
    calibration = segment(epoch(2025), epoch(2026))
    first = segment(epoch(2026), epoch(2026,10))
    last = segment(epoch(2026,10), epoch(2026,12))
    assert (np.diff(t) > 0).all() and (t % H == 0).all()
    assert min(sum(learn),sum(calibration),sum(first)) >= 5000 and sum(last) >= 1000
    for a,b in [(learn,calibration),(calibration,first),(first,last)]:
        assert t[a].max() + DELAY + H < t[b].min()
    p_spot = fit(base,y,learn)
    p = fit(np.column_stack([base,extra]),y,learn)
    cutoff = float(np.quantile(abs(p[calibration]-.5),.9))
    selected = abs(p-.5) >= cutoff
    # Column flags are kept as pairs for score and weekly resampling.
    flags = np.column_stack([t, selected, y, p >= .5, p_spot >= .5]).astype('int64')
    return dict(train=int(learn.sum()), calibration=int(calibration.sum()), threshold=round(cutoff,8)), {
        'janSep': flags[first], 'octNov': flags[last], 'janNov': flags[first | last]}


def score(rows):
    t, pick, y, pos, base = rows.T
    scope = (y != 0)
    chosen = scope & (pick == 1)
    up = y > 0
    correct = (pos == up)
    other = (base == up)
    n = int(chosen.sum())
    weeks = (t + 3*86400) // 604800
    active = np.unique(weeks[chosen])
    bounds = None
    # Resample paired weeks across BOTH symbols, not individual candles.
    if len(active) >= 8:
        weekly = np.array([[(chosen & (weeks==w)).sum(),
                            (chosen & (weeks==w) & correct).sum() - (chosen & (weeks==w) & other).sum()]
                           for w in active])
        idx = np.random.default_rng(19).integers(len(active),size=(2000,len(active)))
        totals = weekly[idx].sum(axis=1)
        bounds = np.round(np.quantile(100*totals[:,1]/totals[:,0],[.025,.975]),3).tolist()
    return dict(hours=int(scope.sum()),flat=int((~scope).sum()),n=n,
                coverage=round(n/max(int(scope.sum()),1),6),hits=int((chosen & correct).sum()),
                spotHits=int((chosen & other).sum()),up=int((chosen & up).sum()),
                changed=int((chosen & (base!=pos)).sum()),allHits=int((scope & correct).sum()),
                allSpotHits=int((scope & other).sum()),weeks=len(active),delta95pp=bounds)


if __name__ == '__main__':
    results = {}
    for symbol in PAIRS:
        settings, series = run(read(symbol))
        results[symbol] = series
        emit('DERIVATIVES', symbol, {**settings, **{k: score(v) for k,v in series.items()}})
    for period in ('janSep','octNov','janNov'):
        emit('DERIVATIVES_TOTAL', period, score(np.vstack([x[period] for x in results.values()])))
