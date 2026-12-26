"""Verify frozen archives before scoring. Never commit or upload the quote cache."""
import argparse
import csv
import hashlib
import sys
from pathlib import Path
import io
import time
import numpy as np
import pandas as pd
import requests

ROOT = Path(__file__).resolve().parent
MONTH_REV='9d19afba6e1a1c2f9c4fbe85cb2fcf2778584dc7'
TICK_REV='c840da4b91ae299c9a687e10875c0d3cfa781e89'
HOST='https://raw.githubusercontent.com/'
sys.path.insert(0,str(ROOT.parent/'review'))
from weekly import minutes, match


def fetch(path,oid,size=None):
    for attempt in range(3):
        try:
            r=requests.get(HOST+path,timeout=60)
        except (requests.Timeout,requests.ConnectionError):
            if attempt==2:
                raise
            time.sleep(3)
            continue
        if r.status_code in (502,503,504) and attempt<2:
            time.sleep(3)
            continue
        r.raise_for_status()
        data=r.content
        if size is not None and len(data)!=size:
            raise ValueError('Incomplete data')
        if hashlib.sha1(f'blob {len(data)}\0'.encode()+data).hexdigest()!=oid:
            raise ValueError('Expected a different pinned blob')
        return data


def sample(frame):
    q=frame[(frame.bid>0)&(frame.ask>frame.bid)&(frame.ask/frame.bid<1.01)].copy()
    q=q.loc[q.index.minute%5==4]
    if not q.index.is_unique or not q.index.is_monotonic_increasing:
        raise ValueError('Grid disorder')
    q.index=q.index.asi8//10**9+60
    q.index.name='slot'
    return q


def month(row):
    sides=[]
    for side in ('bid','ask'):
        name='xauusd_'+side+'_m1_'+row['month'].replace('-','_')+'.csv'
        path=f'kevingtlin/Market-Data-Lab/{MONTH_REV}/xauusd/{side}/m1/{name}'
        v=pd.read_csv(io.BytesIO(fetch(path,row[side])),usecols=['timestamp','close'])
        t=pd.DatetimeIndex(pd.to_datetime(v.timestamp,unit='ms',utc=True))
        if not (t.is_monotonic_increasing and t.is_unique and
                (t.strftime('%Y-%m')==row['month']).all() and (t.second==0).all()):
            raise ValueError('Invalid minute grid')
        sides.append(pd.Series(v.close.to_numpy(),index=t,name=side))
    return pd.concat(sides,axis=1,join='inner')


def week(row):
    path=f"Touhid-HZ/xauusd-tick-data-2026/{TICK_REV}/data/tick/XAUUSD_2026_w{row['week']}.csv.gz"
    q=minutes(fetch(path,row['sha'],int(row['bytes'])),int(row['rows']))
    t0=pd.Timestamp('2026-01-01',tz='UTC')+pd.Timedelta(days=7*(int(row['week'])-1))
    if not (t0<=q.index[0]<=q.index[-1]<t0+pd.Timedelta(days=7)):
        raise ValueError('Week range')
    print('Checked week',row['week'],len(q),flush=True)
    return q


def main():
    p=argparse.ArgumentParser()
    p.add_argument('kind',choices=['months','weeks'])
    p.add_argument('folder',type=Path)
    args=p.parse_args()
    args.folder.mkdir(exist_ok=True,parents=True)
    months=list(csv.DictReader((ROOT/'months.csv').read_text().splitlines()))
    if args.kind=='months':
        for row in months:
            points=sample(month(row))
            if len(points)!=int(row['rows']):
                raise ValueError(row['month'])
            points.to_csv(args.folder/(row['month']+'.csv'))
    else:
        weeks=list(csv.DictReader((ROOT/'weeks.csv').read_text().splitlines()))
        check=month(next(r for r in months if r['month']=='2026-09'))
        match(week(weeks[0]),check)
        x=pd.concat([week(w) for w in weeks[1:]])
        grid=sample(x)
        days=pd.bdate_range('2026-11-02','2026-12-18',tz='UTC')
        counts=x.groupby(x.index.normalize()).size().reindex(days,fill_value=0)
        if (counts<500).any() or not x.index.is_unique or not x.index.is_monotonic_increasing:
            raise ValueError('Insufficient data or overlaps in extension')
        # Retain warm-up days in October for the v3 control. Never score them twice.
        for name,group in grid.groupby(pd.to_datetime(grid.index,unit='s',utc=True).strftime('%Y-%m')):
            group.to_csv(args.folder/(name+'.csv'))


if __name__=='__main__':
    main()
