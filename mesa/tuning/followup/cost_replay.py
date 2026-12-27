"""Frozen bid/ask cost screen, no fitting or dependencies on training modules."""
from pathlib import Path
import json,sys
import numpy as np
import pandas as pd
from audit import score

p=Path(__file__).resolve().parent
params=json.loads((p/'cost-params.json').read_text())
decisions=pd.read_csv(sys.argv[2]).query('h==30').reset_index(drop=True)
raw=pd.read_csv(sys.argv[1],header=None,float_precision='round_trip')
d=raw[raw[1].eq(30)].set_index(0).loc[decisions.slot]
assert np.array_equal(d.index,decisions.slot)
dates=pd.to_datetime(decisions.slot,unit='s',utc=True)
f=[]
for zone in ['UTC','America/New_York','Europe/London']:
    local=dates.dt.tz_convert(zone)
    f.append(np.eye(48)[2*local.dt.hour+local.dt.minute//30])
f.append(d.loc[:,37:102].to_numpy())
x=((np.column_stack(f)-params['center'])/params['scale']).clip(-4,4)
assert np.isfinite(x).all()
chosen=decisions.selected.eq(1)
reports={}
for name,model in params['models'].items():
    move,spread=(x@np.array(model['weights']).T+model['bias']).T
    edge=move*decisions.old-np.maximum(spread,0)
    r={}
    for key,threshold in [('predictedAboveSpread',0),('oneBPBuffer',1)]:
        stats=score(decisions,chosen & edge.gt(threshold),decisions.old)
        if len(sys.argv)>3:
            expected=json.loads(Path(sys.argv[3]).read_text())['sensitivity'][name]['total'][key]
            assert stats==expected
        r[key]=stats
    reports[name]=r
    print('SCREEN',name,json.dumps(r,allow_nan=False))
Path(sys.argv[2]).with_suffix('.cost.json').write_text(json.dumps(reports,indent=2,allow_nan=False)+'\n')
