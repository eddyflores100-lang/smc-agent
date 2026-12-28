"""Read pinned archives and retain only valid minute closes in the temporary job."""
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
import sys,csv,time,requests,shutil
import pandas as pd
root=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(root))
from archive import month,week,match,sample

def retry(fn,r):
    for attempt in range(4):
        try:
            return fn(r)
        except (requests.Timeout,requests.ConnectionError,requests.HTTPError) as exc:
            if attempt==3 or getattr(exc.response,'status_code',503) not in (429,502,503,504): raise
            time.sleep(5*(attempt+1))

def write(x,name):
    assert x.index.is_unique and x.index.is_monotonic_increasing
    x=x[(x.bid>0)&(x.ask>x.bid)&(x.ask/x.bid<1.01)].copy()
    x.index=x.index.asi8//10**9+60
    x=x[['bid','ask']]
    x.to_csv(folder/(name+'.csv'),header=False)
def checked(r):
    x=retry(month,r)
    assert len(sample(x))==int(r['rows'])
    write(x,r['month'])
    return r['month']
months=list(csv.DictReader((root/'months.csv').read_text().splitlines()))
weeks=list(csv.DictReader((root/'weeks.csv').read_text().splitlines()))
folder=Path('minutes')
folder.mkdir()
with ThreadPoolExecutor(max_workers=3) as pool:
    for k in pool.map(checked,months):
        print('Checked',k,flush=True)
match(retry(week,weeks[0]),retry(month,next(r for r in months if r['month']=='2026-09')))
tail=pd.concat([retry(week,w) for w in weeks[1:]])
days=pd.bdate_range('2026-11-02','2026-12-18',tz='UTC')
assert tail.groupby(tail.index.normalize()).size().reindex(days,fill_value=0).min()>=500
separate='--separate' in sys.argv
write(tail if separate else tail[tail.index>=pd.Timestamp('2026-10-21',tz='UTC')],'2026-11plus')
if separate:
    (folder/'2026-11plus.csv').rename('more.csv')
with open('main.csv' if separate else 'minute.csv','wb') as out:
    for p in sorted(folder.glob('*.csv')):
        with p.open('rb') as inp:shutil.copyfileobj(inp,out)
