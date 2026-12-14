"""Observed midpoint around archived official releases; matched control, no causality."""
import argparse,csv,datetime as dt,json,math
from collections import defaultdict
from pathlib import Path
from statistics import median
from zoneinfo import ZoneInfo
NY=ZoneInfo('America/New_York')
if __name__=='__main__':
 p=argparse.ArgumentParser(description=__doc__);p.add_argument('calendar');p.add_argument('roots',nargs='+');a=p.parse_args()
 with open(a.calendar,newline='') as f: rows=list(csv.DictReader(f))
 stamps=[int(r['timestamp']) for r in rows]
 targets=defaultdict(set); windows=[]
 def bucket(t):
  d=dt.datetime.fromtimestamp(t,dt.UTC);return d.year,d.month
 def request(t,h):
  # First full minute strictly after the announcement.
  need=range(t,t+60*h*60,60)
  for z in need:targets[bucket(z)].add(z)
 for r in rows:
  t0=int(r['timestamp']);d=dt.datetime.fromtimestamp(t0,NY);after=t0//60*60+60
  for h in (1,4):
   request(after,h)
   controls=[]
   for off in (-28,-21,-14,-7,7,14,21,28):
    t=int((d+dt.timedelta(days=off)).timestamp())//60*60+60
    if any(abs(t-e)<8*3600 for e in stamps):continue
    controls.append(t);request(t,h)
   windows.append((r['category'],d.year,h,after,controls))
 found={}
 for side in ('bid','ask'):
  j={}
  for y,m in targets:
   name=f'xauusd_{side}_m1_{y}_{m:02d}.csv'
   paths=[Path(k)/str(y)/name for k in a.roots]+[Path(k)/name for k in a.roots]
   file=next((p for p in paths if p.is_file()),None)
   if file is None:continue
   with file.open(newline='') as f:
    for x in csv.DictReader(f):
     t=int(x['timestamp'])//1000
     if t in targets[(y,m)]:
      j[t]=tuple(float(x[c]) for c in ('open','high','low','close'))
  found[side]=j
 def reaction(t,h):
  b,a=found['bid'],found['ask'];m=list(range(t,t+60*h*60,60))
  if not all(z in b and z in a and a[z][0]>b[z][0]>0 and a[z][3]>b[z][3]>0 for z in m):return None
  if max(b[z][1] for z in m)==min(b[z][2] for z in m) and max(a[z][1] for z in m)==min(a[z][2] for z in m):return None
  return math.log((b[m[-1]][3]+a[m[-1]][3])/(b[t][0]+a[t][0]))*1e4
 stats=defaultdict(list)
 for k,y,h,t,controls in windows:
  observed=reaction(t,h); cc=[abs(x) for e in controls if (x:=reaction(e,h)) is not None]
  if observed is not None and len(cc)>=2:stats[k,h,y].append((observed,median(cc)));stats[k,h,'all'].append((observed,median(cc)))
 result=[]
 for (k,h,y),v in sorted(stats.items(),key=str):
  result.append(dict(category=k,hours=h,year=y,n=len(v),up=sum(x[0]>0 for x in v),down=sum(x[0]<0 for x in v),median_abs_bps=round(median(abs(x[0]) for x in v),2),matched_median_abs_bps=round(median(x[1] for x in v),2)))
 print(json.dumps(result,indent=2))
