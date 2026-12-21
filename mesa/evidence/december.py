"""Independent extension of a locked experiment. Never fit any model in this job."""
import io
import gzip
import hashlib
import requests
from delayed import here, np, pd, json, models, observe, delay, H, OUT
from train import daily
import subprocess

TICKS='https://raw.githubusercontent.com/chijing83105-eng/gold-tick-data/34d533644b1745b580bd01825ff04972811fb3f9/data/XAUUSD_'
CHECK='https://raw.githubusercontent.com/BTKzeyrox/pro-trading-data/1656826b28f21958f5509d3a17f4635876c62bc7/xauusd/m1/'


def get(url):
    data=requests.get(url,timeout=35)
    data.raise_for_status()
    if not 10000<len(data.content)<20000000:
        raise ValueError('Unexpected archive size')
    return data.content


def day_quotes(d):
    key=d.strftime('%Y-%m-%d')
    raw=get(TICKS+key+'.csv.gz')
    with gzip.GzipFile(fileobj=io.BytesIO(raw)) as f:
        csv=f.read(100000001)
        assert len(csv)<=100000000
    q=pd.read_csv(io.BytesIO(csv),usecols=['timestamp','bid','ask'])
    q.index=pd.to_datetime(q.pop('timestamp'),utc=True,format='%Y-%m-%d %H:%M:%S.%f')
    assert q.index.is_monotonic_increasing and (q.index.normalize()==d).all() and len(q)>10000
    assert np.isfinite(q.values).all() and (q.ask>=q.bid).all() and q.bid.min()>0
    count=len(q)
    q.index=q.index.floor('min')
    q=q[~q.index.duplicated(keep='last')]
    check=pd.read_csv(io.BytesIO(get(CHECK+key+'.csv')))
    check.index=pd.to_datetime(check.time,unit='s',utc=True)
    assert check.index.is_unique and (check.index.normalize()==d).all()
    match=check.close.reindex(q.index)
    agrees=np.isclose(match,q.bid,atol=.0001,rtol=0)
    print('DAILY',key,count,len(q),len(check),int(agrees.sum()),hashlib.sha256(raw).hexdigest(),flush=True)
    strict=len(q)>=1000 and agrees.sum()/max(len(q),len(check))>=.995
    if not strict:
        print('EXCLUDED FROM PRIMARY',key,flush=True)
    # Neither mismatched minutes nor gaps are carried forward.
    q=q[agrees&(q.ask>q.bid)&(q.ask/q.bid<1.01)&(q.index.minute%5==4)].copy()
    q.index+=pd.Timedelta(minutes=1)
    return q,strict


def main():
    parts=[]
    strict=[]
    for d in pd.bdate_range('2026-12-07','2026-12-18',tz='UTC'):
        try:
            quotes,verified=day_quotes(d)
            parts.append(quotes)
            if verified:strict.append(quotes)
        except (ValueError,AssertionError,requests.RequestException,KeyError,OSError) as e:
            print('EXCLUDED',d,type(e).__name__,str(e)[:130],flush=True)
    assert parts,'No matching observations'
    # Do not relax the pre-specified threshold or pretend the exploratory set passed it.
    if len(strict)>=5:
        evaluate(strict,'PRIMARY')
    else:
        print('PRIMARY_UNAVAILABLE',len(strict),'days of 5 required',flush=True)
    # Every input and both endpoints must agree minute by minute even here.
    evaluate(parts,'MATCHED_ONLY')


def evaluate(parts,label):
    print('SUBSET',label,flush=True)
    q=pd.concat(parts)
    ix,lines,_,y,a,b=observe(q)
    path=OUT/'held.json'
    frozen=(here.parent/'review-weights.mjs').read_text().split('export default ')[-1]
    path.write_text(frozen)
    locked=models(''.join(lines),path)
    proposal=np.array([r['direction'] for r in locked])
    challenger=np.array([r['opponent'] for r in locked])
    selected=np.array([r['accepted'] for r in locked])
    def stats(calls):
        mask=(calls!=0)&np.isfinite(y)&(y!=0)
        spread_ok=np.where(calls>0,b.bid.to_numpy()>a.ask.to_numpy(),b.ask.to_numpy()<a.bid.to_numpy())
        return dict(n=int(mask.sum()),hits=int((mask&(calls==y)).sum()),up=int((mask&(y>0)).sum()),
                    above=int((mask&spread_ok).sum()))
    summary=dict(subset=label,days=len(parts),hours=len(ix),first=str(ix.min()),last=str(ix.max()),
                 missing=int((~np.isfinite(y)).sum()),flat=int((y==0).sum()),all=stats(proposal),
                 reviewed=stats(proposal*selected),technicalSame=stats(challenger*selected))
    print('EXTENSION',json.dumps(summary,separators=(',',':')),flush=True)
    # Compare the existing models separately on those same delayed endpoints.
    macro=daily().reindex(ix.tz_localize(None).normalize())
    yesterday=q.mean(axis=1).reindex(ix-pd.Timedelta(days=1)).to_numpy()
    rows=[]
    for line,prev,m in zip(lines,yesterday,macro.values):
        t,tape,_=json.loads(line)
        rows.append([t,tape,float(prev) if np.isfinite(prev) else None,m.tolist()])
    proc=subprocess.run(['node',str(here/'read-models.mjs')],text=True,capture_output=True,check=True,
         input=''.join(json.dumps(row,allow_nan=False)+'\n' for row in rows))
    decisions=pd.DataFrame([json.loads(line) for line in proc.stdout.splitlines()])
    print('OTHER_DELAYED',json.dumps({k:stats(decisions[k].values) for k in ['base','trained','duo','joint']},
          separators=(',',':')),flush=True)


if __name__=='__main__':main()
