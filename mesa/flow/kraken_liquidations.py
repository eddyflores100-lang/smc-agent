"""Public Kraken Futures. Historical diagnostic only, no accounts and no orders.

https://docs.kraken.com/api-reference/analytics/market-analytics
https://docs.kraken.com/api-reference/charts/market-candles
"""
from datetime import datetime, timezone
import json
import math
import time

import numpy as np
import requests
from sklearn.linear_model import LogisticRegression
from sklearn.preprocessing import StandardScaler


BASE = 'https://futures.kraken.com/api/charts/v1'
HOUR, DAY = 3600, 86400
BLOCK = 21 * DAY
MARKETS = ('PF_XBTUSD', 'PF_ETHUSD', 'PF_SOLUSD')
FEEDS = ('trade', 'liquidation-volume', 'open-interest', 'aggressor-differential')
SESSION = requests.Session()


def log(kind, **detail):
    print(kind, json.dumps(detail, separators=(',', ':'), allow_nan=False), flush=True)


def utc(t):
    return datetime.fromtimestamp(t, timezone.utc).isoformat() if t else None


def hourly(t):
    v = int(t)
    if v >= 10**12:
        if v % 1000:
            raise ValueError('fractional timestamps')
        v //= 1000
    if v % HOUR:
        raise ValueError('not UTC hour')
    return v


def fetch(symbol, feed, start, end, probe):
    if feed == 'trade':
        path, params = f'trade/{symbol}/1h', {'from': start, 'to': end}
    else:
        path, params = f'analytics/{symbol}/{feed}', {'since': start, 'interval': HOUR, 'to': end}
    time.sleep(.3)
    response = SESSION.get(f'{BASE}/{path}', params=params, timeout=12, allow_redirects=False)
    if response.status_code != 200:
        log('UNAVAILABLE', symbol=symbol, path=path, http=response.status_code)
        raise ValueError('non-200 response')
    body = response.json()
    if probe:
        log('SCHEMA', symbol=symbol, feed=feed, keys=list(body)[:8], preview=str(body)[:230])
    if body.get('errors'):
        raise ValueError('provider errors')
    if feed == 'trade':
        values = body['candles']
        stamps = [r['time'] for r in values]
        more = body.get('more_candles')
    else:
        result = body['result']
        stamps, values = result['timestamp'], result['data']
        more = result.get('more')
    if probe:
        log('FIELDS', symbol=symbol, feed=feed, timestamps=len(stamps), points=len(values),
            first=str(stamps[:1]), sample=str(values)[:185], last=str(values)[-115:], more=more)
    if not isinstance(values, list) or len(stamps) != len(values):
        raise ValueError('unexpected schema')
    result = {}
    for raw, value in zip(stamps, values):
        stamp = hourly(raw)
        if not start <= stamp < end or value is None:
            continue
        if feed == 'trade':
            c = float(value['close'])
            if not math.isfinite(c) or c <= 0 or not float(value['volume']) > 0:
                continue
            value = c
        if stamp in result and result[stamp] != value:
            raise ValueError('conflicting duplicate')
        result[stamp] = value
    if more and len(result) < (end - start) // HOUR:
        log('PARTIAL', symbol=symbol, feed=feed, requested=(end-start)//HOUR, received=len(result))
    return result


def history(symbol, end):
    # Newest block doubles as a schema probe. No pagination loops or retry storms.
    streams = {}
    for feed in FEEDS:
        rows = {}
        for j in range(4):
            left, right = end-(j+1)*BLOCK, end-j*BLOCK
            try:
                block = fetch(symbol, feed, left, right, j == 0)
            except (requests.RequestException, ValueError, KeyError, TypeError, OverflowError) as exc:
                log('SKIP', symbol=symbol, feed=feed, start=utc(left),
                    error=type(exc).__name__, reason=str(exc)[:130])
                break
            if not block:
                break
            rows.update(block)
        log('COVERAGE', symbol=symbol, feed=feed, n=len(rows), expected=4*BLOCK//HOUR,
            first=utc(min(rows, default=None)), last=utc(max(rows, default=None)))
        streams[feed] = rows
    return streams


def components(value):
    # Numeric analytics series or named numeric components. No imputation of missing values.
    if isinstance(value, dict):
        values = sorted(value.items())
    elif isinstance(value, list):
        values = list(enumerate(value))
    else:
        values = [('value', value)]
    if not 1 <= len(values) <= 10:
        raise ValueError('unsupported dimension')
    fields = {}
    for name, v in values:
        if isinstance(v, bool) or v is None or not math.isfinite(float(v)):
            raise ValueError('invalid number')
        fields[str(name)] = float(v)
    return fields


def sample(feeds, t):
    # Information stamped at t-2h closes no later than t-1h. The trade-candle
    # close at t is the evaluation origin, never a predictor. Its successor ends at t+1h.
    px = feeds['trade']
    k = t-2*HOUR
    r = [math.log(px[k]/px[k-i*HOUR]) for i in (1, 3, 6)]
    features = {}
    for name in FEEDS[1:]:
        current = components(feeds[name][k])
        previous = components(feeds[name][k-HOUR])
        for field, v in current.items():
            x = f'{name}.{field}'
            features[x] = math.copysign(math.log1p(abs(v)), v)
            d = v-previous[field]
            features[x+'.change'] = math.copysign(math.log1p(abs(d)), d)
    return r, features, int(px[t] > px[t-HOUR]) if px[t] != px[t-HOUR] else None


def study(symbol, feeds, end):
    rows, fields, flat = [], None, 0
    for t in range(end-4*BLOCK, end, HOUR):
        try:
            returns, values, target = sample(feeds, t)
        except (KeyError, ValueError, TypeError, OverflowError):
            continue
        if target is None:
            flat += 1
            continue
        if fields is None:
            fields = list(values)
        if fields != list(values):
            continue
        rows.append([t, target, *returns, *values.values()])
    log('ALIGNED', symbol=symbol, n=len(rows), flat=flat, fields=fields)
    if not rows:
        return False
    a = np.asarray(rows)
    t, y, x = a[:, 0], a[:, 1], a[:, 2:]
    train = t+HOUR < end-2*BLOCK
    cal = (t >= end-2*BLOCK) & (t+HOUR < end-BLOCK)
    test = (t >= end-BLOCK) & (t+HOUR < end)
    sizes = [int(mask.sum()) for mask in (train, cal, test)]
    log('WINDOWS', symbol=symbol, train_cal_test=sizes, test_from=utc(end-BLOCK), end_exclusive=utc(end))
    if sizes[0] < 300 or min(sizes[1:]) < 100 or len(set(y[train])) < 2:
        return False
    assert max(t[train])+HOUR < min(t[cal]) and max(t[cal])+HOUR < min(t[test])

    def fit(data):
        z = StandardScaler().fit(data[train]).transform(data).clip(-5, 5)
        model = LogisticRegression(C=.01, max_iter=400).fit(z[train], y[train])
        return model.predict_proba(z)[:, 1]

    base, augmented = fit(x[:, :3]), fit(x)
    threshold = float(np.quantile(abs(augmented[cal]-.5), .8))
    signal = (abs(augmented-.5) >= threshold) & (augmented != .5)
    for label, mask in [('all', test), ('filtered', test & signal)]:
        n = int(mask.sum())
        a, b = augmented[mask] > .5, base[mask] > .5
        actual = y[mask]
        up = int(actual.sum())
        log('KRAKEN', symbol=symbol, group=label, hours=sizes[2], n=n, hits=int(sum(a == actual)),
            prices=int(sum(b == actual)), disagreements=int(sum(a != b)), up=up,
            constant=max(up, n-up), predicted_up=int(sum(a)), cutoff=round(threshold, 8))
    return True


if __name__ == '__main__':
    # End at the beginning of the latest UTC day. No incomplete periods, orders or lookahead.
    stop = int(time.time()) // DAY * DAY
    log('PROTOCOL', first=utc(stop-4*BLOCK), end=utc(stop), lag_hours=1, horizon_hours=1,
        sources=FEEDS, symbols=MARKETS, exploratory=True, costs_included=False)
    success = []
    for market in MARKETS:
        data = history(market, stop)
        if study(market, data, stop):
            success.append(market)
    log('SUMMARY', evaluated=success, unavailable=[k for k in MARKETS if k not in success])
    if not success:
        raise SystemExit('Insufficient verifiable observations. Check SCHEMA, FIELDS and COVERAGE.')
