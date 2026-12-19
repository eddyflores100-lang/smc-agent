"""Expanding evaluation. No tweaking a rule on the window being scored, no trades."""
import json
import lzma
import sys
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
import numpy as np
import pandas as pd
import requests
from sklearn.ensemble import HistGradientBoostingClassifier, ExtraTreesClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.preprocessing import StandardScaler

sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'radar'))
from train import sample,month,observations,weekly,daily,H,SEED
from scipy.special import expit


def read_day(day):
    def side(which):
        path=f'{day.year}/{day.month-1:02d}/{day.day:02d}/{which}_candles_min_1.bi5'
        url='https://datafeed.dukascopy.com/datafeed/XAUUSD/'+path
        r=requests.get(url,timeout=14)
        r.raise_for_status()
        if len(r.content)>300000:raise ValueError('Unexpected size')
        b=lzma.decompress(r.content,memlimit=2**26)
        a=np.frombuffer(b,dtype='>u4').reshape(-1,6)
        t=a[:,0].astype('int64')
        assert len(a)<=1440 and (t%60==0).all() and (t<86400).all() and (np.diff(t)>0).all()
        assert (a[:,2]>=a[:,3]).all() and (a[:,2]<=a[:,4]).all()
        return pd.Series(a[:,2]/1000,index=day+pd.to_timedelta(t,unit='s'))
    v=pd.DataFrame(dict(bid=side('BID'),ask=side('ASK'))).dropna()
    assert (v.bid<=v.ask).all() and v.bid.median()>500 and v.ask.median()<30000
    return sample(v)


def recent(archive):
    try:
        old=read_day(pd.Timestamp('2026-12-02',tz='UTC'))
        together=old.index.intersection(archive.index)
        assert len(together)>210 and np.isclose(old.loc[together],archive.loc[together],atol=.0001,rtol=0).mean()>.995
        print('Matching 5m bars vs archived ticks',len(together))
        dates=pd.bdate_range('2026-12-07','2026-12-18',tz='UTC')
        with ThreadPoolExecutor(3) as pool:
            return pd.concat(pool.map(read_day,dates))
    except Exception as err:
        print('Latest bi5 block unavailable',type(err).__name__,str(err)[:160])
        return pd.DataFrame()


def original(x,d):
    # Frozen weights only. Cross-check at the original evaluation range.
    raw=Path(__file__).resolve().parents[1]/'radar-weights.mjs'
    m=json.loads(raw.read_text().split('export default ')[-1])
    def scale(a,params):
        return np.clip((a-params[0])/params[1],-4,4)
    z=scale(x[m['columns']].values,m['scale'])
    def prob(a,w):
        return expit(a@w[:-1]+w[-1])
    a=prob(z,m['linear'])
    b=np.choose(d.session.values,[prob(z[:,:m['core']],w) for w in m['sessions']])
    w,bias,out,last=m['dense']
    c=expit(np.tanh(z@w+bias)@out+last[0])
    def traverse(t,j):
        i,cut,l,r,v=t[j]
        if i<0:return v
        return np.where(z[:,i].astype('float32').astype(float)<=cut,traverse(t,l),traverse(t,r))
    f=expit(m['tree'][0]+sum(traverse(t,0) for t in m['tree'][1]))
    votes=np.column_stack([a,b,c,f])
    p=votes.mean(axis=1)
    side=np.where(p>=.5,1,-1)
    design=np.column_stack([abs(p-.5),votes.std(axis=1),side,abs(votes-.5),x[m['qualityCols']],
                            side[:,None]*x[['r15','r60','r240']].values])
    quality=prob(scale(design,m['qualityScale']),m['quality'])
    return p,quality>=m['cutoff']


def restore_yields(macro):
    import io
    import xml.etree.ElementTree as tree
    from time import sleep
    values={}
    for year in range(2015,2027):
        url='https://home.treasury.gov/resource-center/data-chart-center/interest-rates/pages/xml'
        r=requests.get(url,params={'data':'daily_treasury_real_yield_curve','field_tdr_date_value':year},timeout=25)
        r.raise_for_status()
        for row in tree.fromstring(r.content).findall('.//{*}properties'):
            day=row.findtext('{*}NEW_DATE')
            val=row.findtext('{*}TC_10YEAR')
            if day and val:
                values[pd.Timestamp(day[:10])]=float(val)
        sleep(.35)
    if not values:raise ValueError('Missing Treasury observations')
    real=pd.Series(values).sort_index()
    real.index+=pd.Timedelta(days=4)
    aligned=real.reindex(macro.index,method='ffill',tolerance=pd.Timedelta(days=8)).diff(7)
    macro['DFII10Valid']=aligned.notna().astype(int)
    macro['DFII10']=aligned.fillna(0)
    print('US Treasury real yields',len(real))
    return macro


def run():
    macro=daily()
    # Never substitute missing yield history for the exact factors used by the frozen model.
    if macro.DFII10Valid.loc['2024-01-01':'2026-12-04'].mean()<.98:
        macro=restore_yields(macro)
    macro[['T10Y2Y','T10Y2YValid']]=0
    assert macro.DFII10Valid.loc['2024-01-01':'2026-12-04'].mean()>.98
    keys=[(y,m) for y in range(2016,2027) for m in range(1,13) if (y,m)<=(2026,9)]
    with ThreadPoolExecutor(5) as pool:
        q=pd.concat(pool.map(month,keys))
    ext=pd.concat([sample(weekly.week(n)) for n in range(44,50)]).loc['2026-11-01':'2026-12-04']
    more=recent(ext)
    q=pd.concat([q,ext,more])
    x,d,_=observations(q,macro)
    orig,passed=original(x,d)
    idx=x.index
    for part,mask in [('archive',(idx.year>=2024)&(idx<'2026-10-01')),
                      ('extra',(idx>='2026-11-01')&(idx<'2026-12-05'))]:
        expected=json.loads((Path(__file__).resolve().parents[1]/'radar-weights.mjs').read_text().split('export default ')[-1])['study'][part]
        for label,window in [('total',mask),('accepted',passed&mask)]:
            check=expected[label]
            obs=(int(window.sum()),int((((orig>=.5)==(d.sign>0)) & window).sum()),int(((d.sign>0)&window).sum()))
            print('Same inputs check',part,label,obs)
            assert (check['n'],check['hits'],check['up'])==obs,'Cannot reproduce the actual cohort'
    prev=d.sign.shift(2)
    # Exclude the immediately preceding label even if the close is exactly on the boundary.
    x['shortBias']=prev.rolling(48).mean().fillna(0)
    x['longBias']=prev.rolling(480).mean().fillna(0)
    x['regime']=(x.r240>x.vol*5).astype(int)-(x.r240<-x.vol*5).astype(int)
    x['noisy']=(x.vol>x.vol.shift().rolling(720,min_periods=1).median()).astype(int)
    for n in (21,126,504):
        x['hour'+str(n)+'d']=d.sign.groupby(d.hour).transform(lambda s:s.shift(1).rolling(n,min_periods=12).mean()).fillna(0)
    y=(d.sign>0).values
    pred=pd.DataFrame(index=idx)
    pred['frozen']=orig
    pred['session']=.5+.5*x['hour126d']
    pred['momentum']=expit(.01*x.r60)
    pred['reversal']=1-pred.momentum
    pred['prior']=.5+.5*x.longBias
    for year in range(2022,2027):
        cut=pd.Timestamp(f'{year}-01-01',tz='UTC')
        learn=(idx+H<cut)&(idx>=cut-pd.DateOffset(years=5))
        test=idx.year==year
        z=np.clip(StandardScaler().fit(x[learn]).transform(x),-4,4)
        for name,est in [('logistic',LogisticRegression(C=.002,max_iter=400)),
                         ('extra',ExtraTreesClassifier(n_estimators=100,min_samples_leaf=90,random_state=SEED)),
                         ('boost',HistGradientBoostingClassifier(max_iter=60,min_samples_leaf=160,max_leaf_nodes=6,
                             learning_rate=.04,random_state=SEED,early_stopping=False))]:
            pred.loc[test,name]=est.fit(z[learn],y[learn]).predict_proba(z[test])[:,1]
        for k in ['regime','noisy']:
            for state in x[k].unique():
                tr=learn&x[k].eq(state).values
                te=test&x[k].eq(state).values
                if te.any():pred.loc[te,k]=LogisticRegression(C=.001).fit(z[tr],y[tr]).predict_proba(z[te])[:,1]
    names=['logistic','extra','boost','regime','noisy']
    pred['ensemble']=pred[names].mean(axis=1)
    # Give more weight to accurate recent votes, computed causally.
    pool=pred[['session','frozen',*names]]
    perf=pool.ge(.5).eq(pd.Series(y,index=idx),axis=0).astype(int).shift(2).rolling(1000).mean()
    w=np.exp((perf-.5)*24).clip(.1,10)
    pred['adaptive']=(w*pool).sum(axis=1)/w.sum(axis=1)
    for year in range(2024,2027):
        cut=pd.Timestamp(f'{year}-01-01',tz='UTC')
        train=(idx+H<cut)&(idx.year>=2022)
        te=idx.year==year
        blend=pred.ensemble
        direction=np.where(blend>=.5,1,-1)
        f=x[['r15','r60','r240','r1440','trend','vol','position','sin','cos','noisy','regime','VIXHigh','GPRHigh']].copy()
        f['width']=pred[names].std(axis=1)
        f['edge']=(blend-.5).abs()
        f['side']=direction
        f['errors']=blend.ge(.5).eq(pd.Series(y,index=idx)).astype(int).shift(2).rolling(240).mean()
        gate=HistGradientBoostingClassifier(max_iter=45,learning_rate=.045,min_samples_leaf=120,max_leaf_nodes=4,
                early_stopping=False,random_state=SEED).fit(f[train],direction[train]==d.sign.values[train])
        filter_score=gate.predict_proba(f)[:,1]
        # Exclude in-sample scores from the quantile calibration.
        pred.loc[te,'gate']=filter_score[te]
    periods={'archive':(idx.year>=2024)&(idx<'2026-10-01'),
             'extension':(idx>='2026-11-01')&(idx<'2026-12-05'),
             'fresh':idx>='2026-12-07'}
    for name,period in periods.items():
        if not period.any():continue
        print('OBSERVED',name,int(period.sum()))
        for col in pred:
            if col=='gate':
                scores=pred.gate
                # Expanding, past-only cutoff; never fit on a future outcome.
                sel=scores>=scores.shift(2).rolling(2000,min_periods=200).quantile(.90)
                signal=pred.ensemble>=.5
            else:
                scores=(pred[col]-.5).abs()
                sel=passed if col=='frozen' else scores>=scores.shift(2).rolling(2000,min_periods=200).quantile(.90)
                signal=pred[col]>=.5
            valid=period&sel
            n=int(valid.sum())
            hit=int((signal[valid]==y[valid]).sum())
            up=int(y[valid].sum())
            print('SCORE',name,col,'all',int((signal[period]==y[period]).sum()),'filter',n,hit,'up',up,
                'accuracy',round(hit/max(n,1),4),'gain',hit-max(up,n-up),flush=True)


if __name__=='__main__':run()
