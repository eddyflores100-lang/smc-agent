"""Directional votes and frozen gates. Never train on the scoring interval."""
from pathlib import Path
import argparse
import sys
import numpy as np
import pandas as pd
from sklearn.preprocessing import StandardScaler
from sklearn.linear_model import Ridge
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from fit import load, cutoff, FIELDS

def features(d):
    dates=pd.to_datetime(d.slot,unit='s',utc=True)
    z=[]
    for zone in ['UTC','America/New_York','Europe/London']:
        local=dates.dt.tz_convert(zone)
        z.append(np.eye(48)[2*local.dt.hour+local.dt.minute//30])
    return np.column_stack(z+[d[FIELDS].to_numpy()[:,29:]])

def fit(d):
    end=d.slot+35*60+90
    valid=(end<cutoff(2024)) & d.delay.notna() & d.delay.ne(0)
    train=d[valid]
    cal=d[(d.slot>=cutoff(2024)) & (end<cutoff(2025))]
    assert (train.slot.max()+2190<cal.slot.min() and cal.slot.max()+2190<cutoff(2025))
    scaler=StandardScaler().fit(features(train))
    def scale(data):
        return scaler.transform(features(data)).clip(-4,4)
    # Limit the weight of extreme outcomes. Only the delayed label uses later prices.
    y=np.tanh((train.longBP-train.shortBP)/30.)
    model=Ridge(alpha=30000).fit(scale(train),y)
    cut=float(np.quantile(abs(model.predict(scale(cal))),.90))
    params=dict(version='xau-session-2',trained=len(train),through=int(train.slot.max()+2190),
                calibration=len(cal),frozen=int(cal.slot.max()+2190),center=scaler.mean_.tolist(),
                scale=scaler.scale_.tolist(),w=model.coef_.tolist(),intercept=float(model.intercept_),cut=cut)
    return params,lambda data:model.predict(scale(data))

if __name__=='__main__':
    import json
    p=argparse.ArgumentParser()
    p.add_argument('rows')
    p.add_argument('folder',type=Path)
    args=p.parse_args()
    d=load(args.rows,30)
    params,run=fit(d)
    held=d[d.slot>=cutoff(2025)]
    pd.DataFrame(dict(slot=held.slot,raw=run(held))).to_csv(args.folder/'parity.csv',index=False)
    # Every outcome from 2025 onward is overwritten to check that the fit is identical.
    altered=d.copy()
    altered.loc[d.slot>=cutoff(2025),['delay','shortBP','longBP']]=0
    assert params==fit(altered)[0]
    (args.folder/'model.mjs').write_text('export default '+json.dumps(params,allow_nan=False,separators=(',',':'))+'\n')
    print(params['trained'],params['calibration'],params['cut'])
