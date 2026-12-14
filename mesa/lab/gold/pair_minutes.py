"""Aggregate synchronized minute bid/ask into complete UTC H1 candles."""
import csv,sys,math
from pathlib import Path
from collections import defaultdict
def read(p):
    z={}
    with p.open(newline='') as f:
        for r in csv.DictReader(f):
            ms=int(r['timestamp']); prices=tuple(float(r[k]) for k in ('open','high','low','close'))
            if ms%60000 or not all(math.isfinite(x) and x>0 for x in prices):continue
            if ms in z:raise ValueError(f'Duplicate minute in {p.name}')
            z[ms]=prices
    return z
def aggregate(folder):
    for p in sorted(Path(folder).glob('xauusd_bid_m1_*.csv')):
        q=p.with_name(p.name.replace('_bid_','_ask_'))
        if not q.exists():continue
        b,a=read(p),read(q);hours=defaultdict(list)
        for t in sorted(a.keys() & b.keys()):
            if (a[t][0] < b[t][0]) or (a[t][3] < b[t][3]):continue
            hours[t//3600000].append(t)
        for hr,ts in sorted(hours.items()):
            if len(ts)==60 and ts[0]==hr*3600000 and ts[-1]==ts[0]+59*60000:
                yield (hr*3600,b[ts[0]][0],b[ts[-1]][3],a[ts[0]][0],a[ts[-1]][3])
if __name__=='__main__':
    w=csv.writer(sys.stdout);w.writerow(('timestamp','bid_open','bid_close','ask_open','ask_close'))
    w.writerows(aggregate(sys.argv[1]))
