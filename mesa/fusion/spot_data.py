"""Spot features computed at the New York clock. Never use GC=F for spot."""
import numpy as np
import pandas as pd
from concurrent.futures import ThreadPoolExecutor
from research import minute_side

def month(key):
    y,m=key
    pair=pd.concat([minute_side(y,m,k) for k in ['bid','ask']],axis=1,join='inner').dropna()
    pair=pair[(pair.ask>=pair.bid)&(pair.bid>0)&(pair.ask/pair.bid<1.01)].copy()
    pair['mid']=(pair.ask+pair.bid)/2
    pair['cost']=(pair.ask-pair.bid)/pair.mid*1e4
    ny=pair.index.tz_convert('America/New_York')
    f=pair[(ny.dayofweek<5)&(ny.hour>=8)&(ny.hour<17)].copy()
    f['day']=f.index.tz_convert('America/New_York').tz_localize(None).normalize()
    f['minute']=f.index.tz_convert('America/New_York').minute
    f['hour']=f.index.tz_convert('America/New_York').hour
    group=f.groupby('day')
    good=(group.mid.nunique()>100)&(group.mid.count()>=450)
    last15=f[(f.hour==16)&(f.minute>=45)]
    last=last15.groupby('day').last()
    good=good&(last15.groupby('day').mid.nunique()>=3)&(last.minute>=55)
    daily=last[good.reindex(last.index).fillna(False)][['mid','cost']].copy()
    assert len(daily)>=9
    daily['intraRange']=(group.mid.max()/group.mid.min()-1)*1e4
    daily['trendNY']=(daily.mid/group.mid.first()-1)*1e4
    daily['costNY']=group.cost.median()
    # Eligibility is entirely backward-looking. Entries are delayed one minute for a cost proxy.
    q=pair.copy()
    idx=q.index[(ny.minute==0)&(ny.dayofweek<5)&np.isin(ny.hour,[0,4,8,12])]
    h=q.loc[idx].copy()
    r=q.mid.pct_change(fill_method=None)*1e4
    for j in [15,60,240]:
        h['v'+str(j)]=r.rolling(j).std().reindex(idx)
        h['momentum'+str(j)]=q.mid.pct_change(j,fill_method=None).reindex(idx)*1e4
        h['range'+str(j)]=(q.mid.rolling(j).max()/q.mid.rolling(j).min()-1).reindex(idx)*1e4
    h['spread60']=q.cost.rolling(60).median().reindex(idx)
    h['changes']=(r!=0).rolling(60).sum().reindex(idx)
    h['contiguous']=(q.index.to_series().diff(240).reindex(idx)==pd.Timedelta(hours=4))
    # Only these five columns access future observations; they are targets or cost accounting only.
    for k in ['bid','ask','mid']:
        h['out_'+k]=q[k].reindex(idx+pd.Timedelta(hours=4)).to_numpy()
    for k in ['bid','ask']:
        h['in_'+k]=q[k].reindex(idx+pd.Timedelta(minutes=1)).to_numpy()
    h.index=idx.tz_convert('America/New_York').tz_localize(None)
    return daily,h,len(pair)

def spot():
    keys=[(y,m) for y in range(2010,2027) for m in range(1,13) if (y,m)<=(2026,9)]
    with ThreadPoolExecutor(5) as pool:
        parts=list(pool.map(month,keys))
    daily=pd.concat([s[0] for s in parts]).sort_index()
    hours=pd.concat([s[1] for s in parts]).sort_index()
    assert daily.index.is_unique and hours.index.is_unique
    print('Paired minutes, daily marks, candidate windows:',sum(s[2] for s in parts),len(daily),len(hours))
    assert len(daily)==4206
    return daily,hours

def four_hour(h,context):
    # Dropped marks at month boundaries are counted in the audit.
    mask=h.contiguous & (h.changes>=20) & (h.cost>0)
    t=h[mask].copy()
    p=t.mid
    x=t[['cost','v15','v60','v240','momentum15','momentum60','momentum240',
         'range15','range60','range240','spread60','changes']].copy()
    x['sessionSin']=np.sin(t.index.hour*np.pi/12)
    x['sessionCos']=np.cos(t.index.hour*np.pi/12)
    x['weekday']=t.index.dayofweek
    for n in [1,3,6,12,24]:
        x['ret'+str(n)]=p.pct_change(n,fill_method=None)*1e4
    # All daily information is shifted to the next calendar day before aligning with intraday data.
    lagged=context.copy()
    lagged.index+=pd.Timedelta(days=1)
    x=x.join(lagged.reindex(t.index,method='ffill',tolerance=pd.Timedelta(days=5)).add_prefix('d_'))
    x=x.replace([np.inf,-np.inf],np.nan).fillna(0)
    end=t.index+pd.Timedelta(hours=4)
    move=(t.out_mid/p-1)*1e4
    has=t[['out_mid','in_ask','in_bid','out_bid','out_ask']].notna().all(axis=1)
    costs=pd.DataFrame({'long':(t.out_bid/t.in_ask-1)*1e4-1,
                        'short':(1-t.out_ask/t.in_bid)*1e4-1})
    return p,x,end,move.to_numpy(),has.to_numpy(),costs
