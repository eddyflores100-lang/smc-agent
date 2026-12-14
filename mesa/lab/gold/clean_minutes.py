"""Build paired XAU/USD H1 training bars only where matched M1 shows price activity."""
import csv, datetime as dt, math, sys
from pathlib import Path
from collections import defaultdict
from typing import Iterable
HEADER=('timestamp','bid_open','bid_close','ask_open','ask_close')
def read(f):
 out={}
 with f.open(newline='') as h:
  for r in csv.DictReader(h):
   t=int(r['timestamp'])
   if t in out:raise ValueError('Repeated timestamp')
   o,hi,lo,c=(float(r[k]) for k in ('open','high','low','close'))
   if t%60000 or not all(math.isfinite(p) and p>0 for p in (o,hi,lo,c)) or not lo<=min(o,c)<=max(o,c)<=hi:continue
   out[t]=(o,hi,lo,c)
 return out
def aggregate(folder):
 counts=defaultdict(int)
 for file in sorted(Path(folder).glob('xauusd_bid_m1_*.csv')):
  other=file.with_name(file.name.replace('_bid_','_ask_'))
  if not other.exists():continue
  b,a=read(file),read(other)
  hh=defaultdict(list)
  for tm in sorted(a.keys()&b.keys()):
   if a[tm][0]<=b[tm][0] or a[tm][3]<=b[tm][3]:continue
   hh[tm//3600000].append(tm)
  for k,t in sorted(hh.items()):
   counts['observed_hour']+=1
   if len(t)!=60:counts['incomplete']+=1;continue
   if (max(b[u][1] for u in t)==min(b[u][2] for u in t)
       and max(a[u][1] for u in t)==min(a[u][2] for u in t)):
    counts['no_activity']+=1;continue
   if dt.datetime.fromtimestamp(k*3600,dt.UTC).weekday()==5:
    counts['saturday']+=1;continue
   counts['used']+=1
   yield k*3600,b[t[0]][0],b[t[-1]][3],a[t[0]][0],a[t[-1]][3]
 print(dict(counts),file=sys.stderr)
if __name__=='__main__':
 w=csv.writer(sys.stdout);w.writerow(HEADER);w.writerows(aggregate(sys.argv[1]))
