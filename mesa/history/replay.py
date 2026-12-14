"""Replay in exchange session order. No fitting on labels not yet known at origin."""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import io, json, time, traceback
from datetime import datetime, timezone
from urllib.parse import quote
from zoneinfo import ZoneInfo
import numpy as np
import pandas as pd
import requests
from sklearn.linear_model import Ridge
from sklearn.preprocessing import StandardScaler
from sklearn.pipeline import make_pipeline
from sklearn.ensemble import ExtraTreesRegressor

MARKETS={'XAUUSD':('GC=F','088691'),'EURUSD':('EURUSD=X','099741'),
         'GBPUSD':('GBPUSD=X','096742'),'BTCUSD':('BTC-USD','133741'),'NAS100':('NQ=F','209742')}
AUX={'USD':'DX-Y.NYB','WTI':'CL=F','SP':'^GSPC','VIX':'^VIX','TNX':'^TNX','IRX':'^IRX'}
FRED=['DFII10','T10Y2Y','DGS10']
EVENTS={'2022-02-24':'Invasión rusa de Ucrania','2023-10-07':'Ataques en Israel',
        '2024-01-12':'Ataques en Yemen · informe de la ONU','2024-04-13':'Ataque de Irán a Israel'}
NOW=int(time.time())
TODAY=pd.Timestamp(datetime.now(timezone.utc).date())
OUT=Path('results')
OUT.mkdir(exist_ok=True)
def get(url,params):
    r=requests.get(url,params=params,headers={'User-Agent':'Mozilla/5.0 (compatible; AliceLabs Research)'},timeout=24)
    r.raise_for_status()
    return r

def quotes(sym):
    for window in ['max','10y','5y']:
        try:
            params={'interval':'1d','range':window} if window!='max' else {'interval':'1d','period1':946684800,'period2':NOW}
            d=get('https://query1.finance.yahoo.com/v8/finance/chart/'+quote(sym,safe=''),params).json()['chart']['result'][0]
            assert d['meta']['symbol']==sym
            tz=ZoneInfo(d['meta']['exchangeTimezoneName'])
            p={datetime.fromtimestamp(t,tz).date():v for t,v in zip(d['timestamp'],d['indicators']['quote'][0]['close'])
               if v and v>0 and np.isfinite(v) and t<=NOW}
            a=pd.Series(p,dtype=float).sort_index()
            a.index=pd.to_datetime(a.index)
            a=a[(a.index<TODAY)&(a.index>='2000-01-01')]
            if len(a)>900 and a.index.to_series().diff().dt.days.median()<=1:
                return a
        except Exception as e: print(sym,window,type(e).__name__)
    raise ValueError('unavailable '+sym)

def fetch(k):
    try:
        if k=='GPR':
            # Caldara and Iacoviello (2022), Measuring Geopolitical Risk. CC BY.
            url='https://www.matteoiacoviello.com/gpr_files/data_gpr_daily_recent.dta'
            g=pd.read_stata(io.BytesIO(get(url,{}).content),convert_categoricals=False)
            g.columns=g.columns.str.lower()
            print('GPR columns',list(g.columns)[:18])
            date=next((c for c in g if pd.api.types.is_datetime64_any_dtype(g[c])),None)
            if date is None:
                date=next(c for c in ['date','day','daten'] if c in g)
                g[date]=pd.to_datetime(g[date],unit='D',origin='1960-01-01') if pd.api.types.is_numeric_dtype(g[date]) else pd.to_datetime(g[date])
            value=next(c for c in ['gprd','gpr','gprdaily','gpr_d','gpr_daily'] if c in g)
            a=g.set_index(date)[value].dropna().sort_index().rolling(7,min_periods=5).mean().dropna()
            assert a.index.is_unique and a.index.max().year>=2025
        elif k in FRED:
            raw=requests.get('https://fred.stlouisfed.org/graph/fredgraph.csv?id='+k,timeout=45)
            raw.raise_for_status()
            a=pd.read_csv(io.StringIO(raw.text),index_col=0,parse_dates=True,na_values=['.']).iloc[:,0].dropna()
        elif k.startswith('COT'):
            code=MARKETS[k[3:]][1]
            raw=get('https://publicreporting.cftc.gov/resource/6dca-aqww.json',
                    {'$where':"cftc_contract_market_code='"+code+"'","$order":"report_date_as_yyyy_mm_dd DESC","$limit":"1800"}).json()
            a=pd.Series({pd.Timestamp(row['report_date_as_yyyy_mm_dd'][:10]):
                (int(row['noncomm_positions_long_all'])-int(row['noncomm_positions_short_all']))/int(row['open_interest_all'])
                for row in raw if int(row['open_interest_all'])>0}).sort_index()
        else: a=quotes(AUX[k] if k in AUX else MARKETS[k][0])
        assert len(a)>50
        print(k,len(a),a.index[0],a.index[-1])
        return a.sort_index()
    except Exception as e:
        print('missing',k,type(e).__name__)
        return None

def predictors(s,data):
    p=data[s]
    x=pd.DataFrame(index=p.index)
    r=p.pct_change(fill_method=None)*1e4
    for n in [1,3,5,10,21,63]:
        x['ret'+str(n)]=p.pct_change(n,fill_method=None)*1e4
    for n in [5,21,63]:
        x['vol'+str(n)]=r.rolling(n).std()
        x['dev'+str(n)]=p/p.rolling(n).mean()-1
    x['weekday']=p.index.weekday
    x['month']=p.index.month
    tech=len(x.columns)
    coverage={}
    for k in [*AUX,*FRED,'COT'+s,'GPR']:
        a=data.get(k)
        if a is None: continue
        cot=k.startswith('COT')
        # Allow for publication and exchange time differences, never backfill.
        lag=10 if k=='GPR' else 8 if cot else 3 if k in FRED else 1
        a=a.copy()
        a.index+=pd.Timedelta(days=lag)
        z=a.reindex(p.index,method='ffill',tolerance=pd.Timedelta(days=12 if cot else 5))
        coverage[k]=int(z.notna().sum())
        if cot or k in FRED or k in ['VIX','GPR','TNX','IRX']: x[k]=z
        x[k+'Change']=z.diff(5) if cot or k in FRED or k=='GPR' else z.pct_change(5,fill_method=None)
        x[k+'Known']=z.notna().astype(float)
    if 'VIX' in x:x['risk']=(x.VIX>30).astype(float)
    if 'GPR' in x:x['shock']=(x.GPR>x.GPR.shift(1).rolling(252,min_periods=120).quantile(.90)).astype(float)
    return x.replace([np.inf,-np.inf],np.nan).fillna(0),tech,coverage

def replay(p,x,tech):
    # At close i the return ending at i is known. The next label is never used.
    prices=p.to_numpy()
    X=x.to_numpy()
    ret=np.diff(prices)/prices[:-1]*1e4
    valid=(np.diff(p.index.values).astype('timedelta64[D]').astype(int)<=5)
    months=p.index.to_period('M')
    start=570
    errors=[]
    past=[]
    direction=np.zeros(X.shape[1]+1)
    rows=[]
    bias=0.
    i=start
    while i<len(p):
        j=min(len(p),i+1)
        while j<len(p) and months[j]==months[i]:j+=1
        tr=np.arange(64,i)
        tr=tr[valid[tr]]
        assert len(tr)>=450 and max(tr)+1<=i
        y=ret[tr]
        cap=np.quantile(abs(y),.99)
        y=y.clip(-cap,cap)
        center=X[tr].mean(axis=0)
        sd=X[tr].std(axis=0).clip(1e-8)
        preds=[]
        for m in [tech,X.shape[1]]:
            model=make_pipeline(StandardScaler(),Ridge(alpha=2*len(y)))
            model.fit(X[tr,:m],y)
            preds.append(model.predict(X[i:j,:m]))
        forest=ExtraTreesRegressor(n_estimators=16,max_depth=4,min_samples_leaf=45,max_features=.5,random_state=42,n_jobs=1)
        forest.fit(X[tr],y)
        trees=forest.predict(X[i:j])
        for t in range(i,j):
            a,b=preds[0][t-i],preds[1][t-i]
            cand=np.array([0.,y.mean(),a,b,trees[t-i]])
            # Adaptive weights based on previous errors only, regularized to avoid winner chasing.
            w=np.ones(5)/5
            if len(errors)>=60:
                loss=np.mean(np.abs(np.array(errors[-252:])[:,:5]),axis=0)
                w=np.exp(-np.minimum(20,60*(loss-loss.min())/max(.01,loss.mean())))
                w=.85*w/w.sum()+.15/5
            raw=float(w@cand)
            estimate=raw+.2*bias
            interval=np.quantile(np.array(errors[-252:])[:,-1] if len(errors)>60 else y,[.1,.9])
            z=np.r_[1.,np.clip((X[t]-center)/sd,-3.,3.)]
            trial=1/(1+np.exp(-np.clip(direction@z,-6,6)))
            # Compare online estimates before using the current target. Include a fair coin and a smoothed prior.
            prior=(float(np.count_nonzero(y>0))+25)/(50+np.count_nonzero(y))
            options=np.array([.5,prior,trial,.8*prior+.2*trial])
            importance=np.array([.25,.35,.10,.30])
            if len(past)>=100:
                score=np.mean(np.array(past[-504:]),axis=0)
                importance*=np.exp(-np.minimum(16,450*(score-score.min())))
            prob=float(importance@options/importance.sum())
            if t==len(p)-1:
                return pd.DataFrame(rows).set_index('day'),dict(origin=str(p.index[t].date()),base=prices[t],
                    price=prices[t]*(1+estimate/1e4),low=prices[t]*(1+(estimate+interval[0])/1e4),
                    high=prices[t]*(1+(estimate+interval[1])/1e4),pUp=prob,biasBP=.2*bias,weights=w.tolist(),training=len(tr))
            if not valid[t]: continue
            actual=ret[t]
            residual=actual-estimate
            rows.append(dict(day=p.index[t+1],origin=p.index[t],base=prices[t],actual=prices[t+1],
                pUp=prob,predicted=prices[t]*(1+estimate/1e4),bp=estimate,move=actual,lo=estimate+interval[0],
                hi=estimate+interval[1],raw=raw,technical=a,multi=b,forest=trees[t-i],drift=y.mean(),risk=x.iloc[t].get('risk',0),shock=x.iloc[t].get('shock',0)))
            if actual!=0:
                past.append((options-float(actual>0))**2)
                direction=.999*direction+.006*(float(actual>0)-trial)*z
            errors.append([*(actual-cand),residual])
            bias=.97*bias+.03*np.clip(actual-raw,-cap,cap)
        i=j
    raise RuntimeError('too few samples')

def stats(d):
    valid=(d.move!=0)&(d.bp!=0)
    hits=(d.move*d.bp>0)
    q=(d.move!=0)&(d.pUp!=.5)
    selective=q&((d.pUp-.5).abs()>=.05)
    right=(d.pUp-.5)*d.move>0
    return dict(binary=dict(n=int(q.sum()),hits=int(right.sum()),selected=int(selective.sum()),won=int((right&selective).sum()),brier=float(((d.pUp[q]-(d.move[q]>0).astype(int))**2).mean()) if q.any() else None),
        n=len(d),calls=int(valid.sum()),hits=int(hits.sum()),up=int((d.move[valid]>0).sum()),
        mae=float(abs(d.predicted-d.actual).mean()),baseline=float(abs(d.base-d.actual).mean()),
        mape=float((abs(d.predicted-d.actual)/d.actual).mean()),bias=float((d.predicted-d.actual).mean()),
        cover=float(((d.move>=d.lo)&(d.move<=d.hi)).mean()),
        errorsBP={k:round(float(abs(d.move-d[k]).mean()),4) for k in ['technical','multi','forest','drift','raw','bp']})
def example(r):
    return dict(origin=str(r.origin.date()),day=str(r.name.date()),base=r.base,predicted=r.predicted,actual=r.actual,
                error=r.predicted-r.actual,withoutMacro=r.base*(1+r.technical/1e4),withMacro=r.base*(1+r.multi/1e4))
def write(key,data):
    (OUT/(key+'.json')).write_text(json.dumps(data,allow_nan=False,separators=(',',':')))
def build(s,data):
    p=data[s]
    assert p is not None and (TODAY-p.index[-1]).days<=7
    x,tech,coverage=predictors(s,data)
    assert len(coverage)>=5 and 'GPR' in coverage and coverage['GPR']>len(p)*.85
    df,future=replay(p,x,tech)
    assert (df.origin<df.index).all() and df.index.is_unique and len(df)>400
    # A different future must not change historical forecasts.
    if s=='XAUUSD':
        cutoff=700
        truncated={k:(v.loc[:p.index[cutoff]] if v is not None else None) for k,v in data.items()}
        xx,mm,_=predictors(s,truncated)
        dd,f=replay(truncated[s],xx,mm)
        assert np.allclose(dd.predicted,df.loc[dd.index].predicted,rtol=1e-10,atol=1e-10)
        assert np.allclose(dd.pUp,df.loc[dd.index].pUp,rtol=1e-10)
        assert np.isclose(f['price'],df.loc[p.index[cutoff+1]].predicted,rtol=1e-10)
        print('future truncation parity',len(dd)+1)
    years={}
    for year,d in df.groupby(df.index.year):
        years[str(year)]=stats(d)
        # Archive forecast returns, realized residuals and calibrated limits in basis points.
        write(s+'-'+str(year),[[str(t.date()),str(r.origin.date()),*[round(float(r[k]),6) for k in ['bp','move','lo','hi','technical','multi','raw','pUp']],round(r.predicted,8),round(r.predicted-r.actual,8)] for t,r in d.iterrows()])
    events=[]
    for day,label in EVENTS.items():
        after=df[df.origin>=pd.Timestamp(day)+pd.Timedelta(days=1)]
        if len(after) and (after.iloc[0].origin-pd.Timestamp(day)).days<=6:
            events.append(dict(event=day,label=label,**example(after.iloc[0])))
    jan=[example(r) for _,r in df.loc['2024-01-01':'2024-01-31'].iterrows()]
    prev=Path('previous/replay/'+s+'.json')
    old=json.loads(prev.read_text()) if prev.is_file() else {}
    # Keep each published forecast immutable and resolve only the first later session.
    live=old.get('forward',[])
    if old.get('bars'):assert len(p)>=old['bars']*.98 and old['end']<=future['origin']
    for item in live:
        if 'actual' in item:continue
        nextp=p[p.index>pd.Timestamp(item['origin'])]
        if not len(nextp):continue
        item.update(day=str(nextp.index[0].date()),actual=float(nextp.iloc[0]),error=item['price']-float(nextp.iloc[0]))
        if (item['day']==item['issuedDay'] and item['issued']%86400>=4*3600) or item['day']<item['issuedDay'] or (nextp.index[0]-pd.Timestamp(item['origin'])).days>5:item['late']=True
    if NOW%86400<4*3600 and (not live or live[-1]['origin']<future['origin']):
        live.append(dict(origin=future['origin'],price=future['price'],base=future['base'],issued=NOW,issuedDay=str(TODAY.date()),pUp=future['pUp'],version=3))
    report=dict(schema=1,version=3,asset=s,ticker=MARKETS[s][0],created=NOW,first=str(p.index[0].date()),bars=len(p),
        start=str(df.index[0].date()),end=str(df.index[-1].date()),sources=coverage,years=years,
        all=stats(df),recent=stats(df.tail(252)),risk=stats(df[df.risk==1]) if df.risk.sum()>20 else None,
        shock=stats(df[df.shock==1]) if df.shock.sum()>20 else None,january=jan,events=events,latest=example(df.iloc[-1]),next=future,forward=live)
    print(s,json.dumps(report['all']),len(jan),len(events),flush=True)
    write(s,report)

if __name__=='__main__':
    keys=[*MARKETS,*AUX,*FRED,'GPR',*['COT'+s for s in MARKETS]]
    with ThreadPoolExecutor(5) as pool:data=dict(zip(keys,pool.map(fetch,keys)))
    count=0
    for symbol in MARKETS:
        try:build(symbol,data);count+=1
        except Exception:traceback.print_exc()
    assert count==len(MARKETS)
