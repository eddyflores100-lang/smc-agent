"""Walk-forward XAU/USD H4 replay: repeat monthly without seeing future labels."""
import argparse,csv,datetime as dt,json
from pathlib import Path
from zoneinfo import ZoneInfo
import numpy as np
from sklearn.linear_model import Ridge
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from gold_spot import read_csv
from forward_eval import samples

UTC=dt.UTC
NY=ZoneInfo('America/New_York')
NAMES=('base_price','session_volatility','spread','events','market_rebuilt','macro_geopolitical_rebuilt')
def stamp(y,m=1):return dt.datetime(y,m,1,tzinfo=UTC).timestamp()
def events(path):
 if not path:return np.empty((0,)),np.empty((0,),dtype=str)
 with open(path,newline='') as f:
  rows=list(csv.DictReader(f))
 a=[]
 for r in rows:
  from urllib.parse import urlsplit
  link=urlsplit(r['source_url'])
  if link.scheme!='https' or link.hostname not in ('www.bls.gov','www.federalreserve.gov'):raise ValueError('untrusted event source')
  when=float(r['timestamp']); k={'empsit':'JOBS','cpi':'CPI','fomc':'FOMC'}[r['category']]
  if k not in ('CPI','JOBS','FOMC') or not np.isfinite(when):raise ValueError('invalid event')
  a.append((when,k))
 return np.array([x[0] for x in a]),np.array([x[1] for x in a])
def delayed_series(path,t,keys,lag_days):
 out=[]
 time=[]
 with open(path,newline='') as f:
  for row in csv.DictReader(f):
   try:
    v=[float(row[k]) for k in keys]
    if not all(np.isfinite(v)):continue
    d=dt.date.fromisoformat(row.get('observation_date') or row['Date'])
    time.append(dt.datetime.combine(d,dt.time(0),UTC).timestamp()+86400*lag_days)
    out.append(v)
   except (ValueError,KeyError,TypeError):continue
 a=np.asarray(out); dates=np.asarray(time); jj=np.searchsorted(dates,t,side='right')-1
 if len(a)<100 or np.any(jj<10) or np.any(np.diff(dates)<=0) or np.any(t-dates[jj]>12*86400):raise ValueError('Missing or stale reconstructed series: '+str(path))
 return np.column_stack((a[jj]-a[jj-1],a[jj]-a[jj-5],a[jj]))
def build(rows,news,external=None):
 rows=sorted(rows);a=np.asarray(rows,dtype=float)
 t,e,_,L,S=samples(rows,4)
 # Only the previous closed quotes are input, and setups require gap-free lookback.
 q=(a[:,2]+a[:,4])/2
 idx={int(x):i for i,x in enumerate(a[:,0])}
 j=np.array([idx[int(x)] for x in t])
 clean=np.array([np.all(np.diff(a[i-12:i+4,0])==3600) for i in j])
 t,e,L,S,j=(x[clean] for x in (t,e,L,S,j))
 end=q[j+3]; base=q[j-1]; actual=np.log(end/base)
 log=np.log(q); r=np.diff(log,prepend=log[0]);r[np.diff(a[:,0],prepend=a[0,0])!=3600]=0.
 F=[]
 et,ek=news
 for ts,i in zip(t,j):
  v=max(1e-6,np.std(r[i-12:i]))
  clock=dt.datetime.fromtimestamp(ts,NY).hour
  hit=[float(np.any((et<=ts)&(et>ts-8*3600)&(ek==k))) for k in ('CPI','JOBS','FOMC')]
  F.append([*(r[i-w:i].sum() for w in (1,3,6,12)),np.sin(clock*np.pi/12),np.cos(clock*np.pi/12),np.log(v),np.std(r[i-4:i])/v,
            (a[i-1,4]-a[i-1,2])/q[i-1],np.mean((a[i-6:i,4]-a[i-6:i,2])/q[i-6:i]),*hit])
 F=np.asarray(F)
 if external:
  rates=delayed_series(external[0],t,['DFII10'],7)
  dollar=delayed_series(external[1],t,['DTWEXBGS'],7)
  # Retrospective reconstituted news aggregate (not available in this form in 2023).
  geopolitics=delayed_series(external[2],t,['GPR_AI','THREATS_GPR_AI','ACTS_GPR_AI','GPR_OIL'],3)
  F=np.column_stack((F,rates,dollar,geopolitics))
 return t,e,L,S,base,end,actual,F
def score(pred,actual,base,end,L,S):
 n=len(actual)
 if not n:return None
 direction=np.where(pred>0,1,-1);net=np.where(direction==1,L,S)-1
 price=base*np.exp(pred)
 return dict(n=n,hits=int(((pred>0)==(actual>0)).sum()),acc=round(float(((pred>0)==(actual>0)).mean()*100),2),
             mae=round(float(np.abs(price-end).mean()),3),persistence_mae=round(float(np.abs(base-end).mean()),3),
             net_sum_bps=round(float(net.sum()),2))
def train(X,y,keep,cols):
 m=make_pipeline(StandardScaler(),Ridge(alpha=18.))
 return m.fit(X[keep,:cols],np.clip(y[keep],-.03,.03))
def evaluate(D,y0,y1,have_events,seen_min=90):
 t,e,L,S,base,end,y,X=D
 sums={}; folds=[]; examples=[]; traces=[]
 for year in range(y0,y1+1):
  yr={k:[] for k in ('baseline_no_change','down_majority','adaptive',*NAMES)}
  for mo in range(1,13):
   a=stamp(year,mo);b=stamp(year+1) if mo==12 else stamp(year,mo+1)
   if b>e[-1]+7*86400:continue
   test=(t>=a)&(e<=b)
   prev=(e<=a)&(t>=a-75*86400)
   cutoff=a-75*86400; prior=e<=cutoff
   if test.sum()<12 or prior.sum()<seen_min or prev.sum()<24:continue
   sizes=(4,8,10,13,19,31) if X.shape[1]>=31 else (4,8,10,13)
   use=dict(zip(NAMES,sizes))
   if not have_events:use.pop('events',None)
   prev_idx=np.flatnonzero(prev)
   vals={}
   preds={}
   for k,c in use.items():
    model=train(X,y,prior,c)
    pv=model.predict(X[prev_idx,:c])
    vals[k]=score(pv,y[prev],base[prev],end[prev],L[prev],S[prev])
    # Refit on known closed outcomes after selecting by preceding validation.
    preds[k]=train(X,y,e<=a,c).predict(X[test,:c])
   # Candidate prioritizes errors in forecasted prices; selection never sees the test month.
   chosen=min((k for k in vals if not k.endswith('_rebuilt')),key=lambda k:vals[k]['mae'])
   preds['adaptive']=preds[chosen]
   preds['baseline_no_change']=np.zeros(test.sum())
   prev_known=e<=a
   preds['down_majority']=np.full(test.sum(),1e-12 if np.mean(y[prev_known]>0)>.5 else -1e-12)
   month=f'{year}-{mo:02}'
   ii=np.flatnonzero(test)
   for k,p in preds.items():
    yr[k].append((p,ii))
   folds.append({'month':month,'chosen':chosen,'fit_windows':int(prev_known.sum()),'validation':vals[chosen],
      'result':score(preds['adaptive'],y[test],base[test],end[test],L[test],S[test])})
   for z,p in zip(ii,preds['adaptive']):
    traces.append((int(t[z]),month,chosen,float(p),float(y[z]),float(base[z]),float(end[z]),float(L[z]),float(S[z]),float(X[z,6]),float(X[z,8]),*map(float,X[z,10:13])))
   if year==2023 and len(examples)<4:
    examples.append(dict(entry_utc=dt.datetime.fromtimestamp(t[ii[0]],UTC).isoformat(),known_mid=round(float(base[ii[0]]),3),
        expected_mid=round(float(base[ii[0]]*np.exp(preds['adaptive'][0])),3),actual_mid=round(float(end[ii[0]]),3),candidate=chosen))
  year_obj={}
  for k,pairs in yr.items():
   if not pairs:continue
   p=np.concatenate([u[0] for u in pairs]);ii=np.concatenate([u[1] for u in pairs])
   year_obj[k]=score(p,y[ii],base[ii],end[ii],L[ii],S[ii])
   if k=='baseline_no_change':year_obj[k].update(acc=None,hits=None,net_sum_bps=None)
  sums[year]=year_obj
 return dict(years=sums,monthly=folds,examples=examples),traces
def analyze(traces):
 out={}
 for y in sorted({r[1][:4] for r in traces}):
  sample=[r for r in traces if r[1].startswith(y)]
  if not sample:continue
  x=np.asarray([r[3:] for r in sample]);vcut=np.quantile(x[:,6],.75);scut=np.quantile(x[:,7],.75)
  masks={'volatilidad_alta':x[:,6]>=vcut,'volatilidad_resto':x[:,6]<vcut,'spread_alto':x[:,7]>=scut,'spread_resto':x[:,7]<scut,
   'tras_CPI':x[:,8]>0,'tras_empleo':x[:,9]>0,'tras_Fed':x[:,10]>0}
  for name,a,b in [('Asia',0,6),('Europa',6,12),('Nueva York',12,18),('cierre EE. UU.',18,24)]:
   h=np.array([dt.datetime.fromtimestamp(r[0],NY).hour for r in sample]);masks[name]=(h>=a)&(h<b)
  out[y]={k:score(p[:,0],p[:,1],p[:,2],p[:,3],p[:,4],p[:,5]) for k,m in masks.items() if len(p:=x[m])}
 return out
if __name__=='__main__':
 p=argparse.ArgumentParser(description=__doc__);p.add_argument('files',nargs='+');p.add_argument('--calendar');p.add_argument('--trace');p.add_argument('--external',nargs=3,metavar=('RATES','USD','GPR'));p.add_argument('--end-year',type=int,default=2025)
 a=p.parse_args();rows=[r for f in a.files for r in read_csv(f)]
 if len(rows)!=len({r[0] for r in rows}):raise ValueError('duplicate hours')
 E=events(a.calendar);r,t=evaluate(build(rows,E,a.external),2023,a.end_year,bool(len(E[0])))
 r['regimes_posthoc']=analyze(t);r['calendar_events']=len(E[0]);r['reconstructed_external_exploratory_only']=bool(a.external)
 if a.trace:
  with open(a.trace,'w',newline='') as f:
   w=csv.writer(f);w.writerow(['entry_utc','month','variant','log_pred_return','actual_log_return','prior_mid','real_close','long_before_slip_bps','short_before_slip_bps','log_vol','spread','cpi_last8h','jobs_last8h','fomc_last8h']);w.writerows(t)
 print(json.dumps(r,indent=2))
