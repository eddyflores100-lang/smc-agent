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


def restore_yields(macro, training=True):
    import requests
    import xml.etree.ElementTree as tree
    from time import sleep
    values={}
    for year in range(2010 if training else macro.index[-1].year-1,macro.index[-1].year+1):
        url='https://home.treasury.gov/resource-center/data-chart-center/interest-rates/pages/xml'
        r=requests.get(url,params={'data':'daily_treasury_real_yield_curve','field_tdr_date_value':year},timeout=25)
        r.raise_for_status()
        for row in tree.fromstring(r.content).findall('.//{*}properties'):
            day=row.findtext('{*}NEW_DATE')
            val=row.findtext('{*}TC_10YEAR')
            if day and val:
                values[pd.Timestamp(day[:10])]=float(val)
        sleep(.35)
    if not values:raise ValueError('Missing Treasury observations')
    real=pd.Series(values).sort_index()
    real.index+=pd.Timedelta(days=4)
    aligned=real.reindex(macro.index,method='ffill',tolerance=pd.Timedelta(days=8)).diff(7)
    macro['DFII10Valid']=aligned.notna().astype(int)
    macro['DFII10']=aligned.fillna(0)
    print('US Treasury real yields',len(real))
    valid=real.loc[:macro.index[-1]]
    if valid.empty or macro.index[-1]-valid.index[-1]>pd.Timedelta(days=8):
        raise ValueError('Expired real yields')
    return dict(day=str((valid.index[-1]-pd.Timedelta(days=4)).date()),value=float(valid.iloc[-1]))


def daily(training=True):
    end = pd.Timestamp.now('UTC').normalize().tz_localize(None)
    days = pd.date_range('2010-01-01', end)
    features = pd.DataFrame(index=days)
    latest = {}
    with ThreadPoolExecutor(5) as pool:
        for k, raw in zip(KEYS, pool.map(fetch, KEYS)):
            if k=='T10Y2Y':
                # Preserve the shape and constant value in the locked experiment.
                raw = None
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
    if 'DFII10' not in latest:
        latest['DFII10']=restore_yields(features,training)
    if not all(k in latest for k in ('DFII10','USD','GPR','TNX','VIX','WTI')):
        raise ValueError('Insufficient macro coverage')
    state = dict(day=str(end.date()),created=int(time.time()),sources=latest,
                 columns=list(features.columns),x=features.iloc[-1].tolist())
    (OUT/'context.json').write_text(json.dumps(state,allow_nan=False))
    print('As of',state['day'],latest)
    return features


if __name__=='__main__':
    daily(training=False)
