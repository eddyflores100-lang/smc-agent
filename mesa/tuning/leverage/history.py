"""Reconstruct matched one-minute paths and the original 5-minute feature grid. Scratch files only."""
from pathlib import Path
import sys,csv
import pandas as pd
from concurrent.futures import ThreadPoolExecutor
root=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(root))
from archive import match,month,week,sample
months=list(csv.DictReader((root/'months.csv').read_text().splitlines()))
folder=Path('quotes')
folder.mkdir(exist_ok=False)
if sys.argv[1]=='long':
    rows=[r for r in months if r['month']>='2024-12']
    def checked(r):
        x=month(r)
        assert len(sample(x))==int(r['rows'])
        return x
    with ThreadPoolExecutor(max_workers=3) as pool:
        frame=pd.concat(pool.map(checked,rows))
else:
    weeks=list(csv.DictReader((root/'weeks.csv').read_text().splitlines()))
    match(week(weeks[0]),month(next(r for r in months if r['month']=='2026-09')))
    frame=pd.concat([week(w) for w in weeks[1:]])
    counts=frame.groupby(frame.index.normalize()).size().reindex(pd.bdate_range('2026-11-02','2026-12-18',tz='UTC'),fill_value=0)
    assert counts.min()>=500
assert frame.index.is_unique and frame.index.is_monotonic_increasing
grid=sample(frame)
for name,g in grid.groupby(pd.to_datetime(grid.index,unit='s',utc=True).strftime('%Y-%m')):
    g.to_csv(folder/(name+'.csv'))
frame=frame[(frame.bid>0)&(frame.ask>frame.bid)&(frame.ask/frame.bid<1.01)].copy()
frame.index=frame.index.asi8//10**9+60
frame.to_csv('minute.csv',index_label='slot')
print('Verified price pairs',len(frame),len(grid))
