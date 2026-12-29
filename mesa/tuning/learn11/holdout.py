"""Use late December only after freezing candidate model code. Verify content hashes and sizes."""
import sys,csv,time
from pathlib import Path
import pandas as pd
import requests
root=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(root))
import archive
last_revision='bfdbaf04f34d410b1458dbb5249a9af3f23d5623'
weeks=list(csv.DictReader((root/'weeks.csv').read_text().splitlines()))[1:]
weeks.append(dict(week='52',bytes=2333401,sha='40204be9473d8f028baf496f7c7929afde8fa5a6',rows=287208))
append='--append' in sys.argv
if append:
    assert Path('more.csv').is_file()
    weeks=weeks[-1:]
frames=[]
for row in weeks:
    if int(row['week'])==52:archive.TICK_REV=last_revision
    for i in range(4):
        try:
            frames.append(archive.week(row))
            break
        except (requests.Timeout,requests.ConnectionError,requests.HTTPError):
            if i==3:raise
            time.sleep(4*(1+i))
x=pd.concat(frames)
assert x.index.is_unique and x.index.is_monotonic_increasing
x=x[(x.bid>0)&(x.ask>x.bid)&(x.ask/x.bid<1.01)].copy()
x.index=x.index.asi8//10**9+60
if append:
    import csv
    with open('more.csv') as r:
        *_,last=r.readlines()
    assert int(last.split(',')[0])<x.index[0]
x[['bid','ask']].to_csv('more.csv',header=False,mode='a' if append else 'w')
