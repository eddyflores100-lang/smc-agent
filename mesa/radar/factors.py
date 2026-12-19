"""Daily state with conservative lags. Never read today's headlines into the archive."""
from pathlib import Path
import sys
import time
import json
from concurrent.futures import ThreadPoolExecutor
import numpy as np
import pandas as pd
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'history'))
from replay import fetch

KEYS = dict(USD=2, WTI=2, TNX=2, VIX=2, DFII10=4, T10Y2Y=4, GPR=10)
OUT = Path('output')
OUT.mkdir(exist_ok=True)


def daily():
    end = pd.Timestamp.now('UTC').normalize().tz_localize(None)
    days = pd.date_range('2010-01-01', end)
    features = pd.DataFrame(index=days)
    latest = {}
    with ThreadPoolExecutor(5) as pool:
        for k, raw in zip(KEYS, pool.map(fetch, KEYS)):
            delay = KEYS[k]
            if raw is None:
                v = pd.Series(np.nan,index=days)
            else:
                raw = raw.dropna().sort_index()
                raw.index += pd.Timedelta(days=delay)
                raw = raw.loc[:end]
                v = raw.reindex(days,method='ffill',tolerance=pd.Timedelta(days=8))
                if not raw.empty and np.isfinite(v.iloc[-1]):
                    latest[k] = dict(day=str((raw.index[-1]-pd.Timedelta(days=delay)).date()), value=round(float(v.iloc[-1]),5))
            features[k] = v.diff(7) if k in ['DFII10','T10Y2Y','TNX'] else v.pct_change(7,fill_method=None)
            if k in ['VIX','GPR']:
                features[k+'High'] = (v > v.shift().rolling(365,min_periods=120).quantile(.9)).astype(int)
            features[k+'Valid'] = features[k].notna().astype(int)
    features = features.replace([np.inf,-np.inf],np.nan).fillna(0)
    if len(latest)<3:
        raise ValueError('Insufficient macro coverage')
    state = dict(day=str(end.date()),created=int(time.time()),sources=latest,
                 columns=list(features.columns),x=features.iloc[-1].tolist())
    (OUT/'context.json').write_text(json.dumps(state,allow_nan=False))
    print('As of',state['day'],latest)
    return features


if __name__=='__main__':
    daily()
