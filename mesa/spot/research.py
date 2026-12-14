"""Independent spot research, never append futures or current web data to old spot series."""
import sys,io,json,time
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
import numpy as np
import pandas as pd
import requests
from sklearn.linear_model import Ridge
from sklearn.preprocessing import StandardScaler
from sklearn.pipeline import make_pipeline
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'history'))
from replay import fetch,AUX,FRED,predictors,replay,stats,example,EVENTS,write,NOW
REV='9d19afba6e1a1c2f9c4fbe85cb2fcf2778584dc7'
BASE='https://raw.githubusercontent.com/kevingtlin/Market-Data-Lab/'+REV+'/xauusd/'
def minute_side(year,month,side):
    title=f'xauusd_{side}_m1_{year}_{month:02d}.csv'
    url=BASE+side+'/m1/'+title
    for attempt in range(3):
        try:
            r=requests.get(url,timeout=25)
            r.raise_for_status()
            df=pd.read_csv(io.BytesIO(r.content),usecols=['timestamp','close'])
            idx=pd.to_datetime(df.timestamp,unit='ms',utc=True)
            assert idx.is_unique and idx.is_monotonic_increasing and (idx.dt.month==month).all() and (idx.dt.year==year).all()
            return pd.Series(df.close.to_numpy(),index=idx,name=side)
        except Exception:
            if attempt==2:raise
            time.sleep(2**attempt)

def month_pair(key):
    y,m=key
    pair=pd.concat([minute_side(y,m,k) for k in ['bid','ask']],axis=1,join='inner').dropna()
    pair=pair[(pair.ask>=pair.bid)&(pair.bid>0)&(pair.ask/pair.bid<1.01)].copy()
    pair['mid']=(pair.ask+pair.bid)/2
    pair['cost']=(pair.ask-pair.bid)/pair.mid*1e4
    ny=pair.index.tz_convert('America/New_York')
    frame=pair[(ny.dayofweek<5)&(ny.hour>=8)&(ny.hour<17)].copy()
    frame['day']=frame.index.tz_convert('America/New_York').tz_localize(None).normalize()
    frame['minute']=frame.index.tz_convert('America/New_York').minute
    frame['hour']=frame.index.tz_convert('America/New_York').hour
    group=frame.groupby('day')
    # Avoid padded holidays, shortened days, incomplete pairs and stale quotes.
    good=(group.mid.nunique()>100)&(group.mid.count()>=450)
    window=frame[(frame.hour==16)&(frame.minute>=45)]
    last=window.groupby('day').last()
    good=good & (window.groupby('day').mid.nunique()>=3) & (last.minute>=55)
    last=last[good.reindex(last.index).fillna(False)]
    assert len(last)>=9,(y,m,len(last))
    return last[['mid','cost']],len(pair)

def freeze_small(p):
    # Portable price-only challenger. Forecast at the same NY fixing, not for a different vendor.
    ret=p.pct_change(fill_method=None)*1e4
    x=pd.concat([ret.shift(k) for k in range(5)]+[ret.rolling(5).std()],axis=1)
    y=ret.shift(-1)
    ok=x.notna().all(axis=1)&y.notna()&(p.index.to_series().shift(-1).sub(p.index).dt.days<=5)
    return x.to_numpy(),y.to_numpy(),ok.to_numpy()

def research():
    keys=[(y,m) for y in range(2010,2027) for m in range(1,13) if (y,m)<=(2026,9)]
    with ThreadPoolExecutor(5) as tp:
        parts=[]
        for n,part in enumerate(tp.map(month_pair,keys)):
            if n%24==0:print('complete through',keys[n],flush=True)
            parts.append(part)
        cols=[*AUX,*FRED,'GPR','COTXAUUSD']
        data=dict(zip(cols,tp.map(fetch,cols)))
    panel=pd.concat([a for a,n in parts]).sort_index()
    assert panel.index.is_unique
    p=data['XAUUSD']=panel.mid
    x,tech,coverage=predictors('XAUUSD',data)
    assert len(coverage)>=5 and 'GPR' in coverage
    x['spread']=panel.cost
    df,_=replay(p,x,tech)
    # Check a point after the January 2024 weekend with all later rows removed.
    end=pd.Timestamp('2024-01-26')
    sub={k:v.loc[:end] if v is not None else None for k,v in data.items()}
    cut,mt,_=predictors('XAUUSD',sub)
    cut['spread']=panel.cost.reindex(cut.index)
    _,forecast=replay(sub['XAUUSD'],cut,mt)
    assert abs(forecast['price']-df.loc['2024-01-29'].predicted)<1e-6
    print('weekend cutoff verified')
    small,y,valid=freeze_small(p)
    errors=[]
    for i in range(570,len(p)):
        if i==570 or p.index[i].month!=p.index[i-1].month or i==len(p)-1:
            t=np.flatnonzero(valid[:i])
            learner=make_pipeline(StandardScaler(),Ridge(alpha=len(t)*2)).fit(small[t],y[t])
        if valid[i]:
            errors.append([abs(y[i]-learner.predict(small[i:i+1])[0]),abs(y[i])])
    scale,reg=learner.steps[0][1],learner.steps[1][1]
    portable=dict(mean=scale.mean_.tolist(),scale=scale.scale_.tolist(),coef=reg.coef_.tolist(),bias=float(reg.intercept_),
                  maeBP=np.mean(errors,axis=0).tolist(),n=len(errors))
    events=[]
    for date,title in EVENTS.items():
        rows=df[df.origin>pd.Timestamp(date)]
        if len(rows):events.append(dict(event=date,label=title,**example(rows.iloc[0])))
    s=dict(schema=1,created=NOW,asset='SPOT',revision=REV,first=str(p.index[0].date()),last=str(p.index[-1].date()),
           start=str(df.index[0].date()),bars=len(p),minutes=sum(n for a,n in parts),all=stats(df),
           years={str(k):stats(v) for k,v in df.groupby(df.index.year)},sources=coverage,
           sample=example(df.loc['2024-01-29']),events=events,portable=portable,
           high=stats(df[df.shock==1]) if df.shock.sum()>30 else None)
    print(s['minutes'],s['bars'],s['all'],s['sample'],s['portable'])
    write('SPOT',s)
if __name__=='__main__':research()
