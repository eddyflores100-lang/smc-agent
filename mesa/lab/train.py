"""Public series only. Models are evaluated on a final chronological block."""
import os, time, json, traceback, math, requests
from urllib.parse import quote
from pathlib import Path
import numpy as np
import torch
from torch import nn
from challenger import fit_trial
from specialists import fit_specialists
from hmmlearn.hmm import GaussianHMM
from xgboost import XGBClassifier
from catboost import CatBoostClassifier
from lightgbm import LGBMClassifier
from sklearn.linear_model import LogisticRegression

SYMBOLS={'BTCUSD':'BTC-USD','EURUSD':'EURUSD=X','GBPUSD':'GBPUSD=X','XAUUSD':'GC=F','NAS100':'NQ=F'}
COST={'BTCUSD':12,'EURUSD':2,'GBPUSD':3,'XAUUSD':4,'NAS100':3}
NOW=int(time.time())
torch.set_num_threads(1)
torch.use_deterministic_algorithms(True)
os.makedirs('output',exist_ok=True)

def history(symbol,daily):
    interval='1d' if daily else '1h'
    duration='10y' if daily else '2y'
    host='https://query1.finance.yahoo.com/v8/finance/chart/'
    for window in ([duration,'5y'] if daily else [duration,'1y','6mo']):
        try:
            res=requests.get(host+quote(SYMBOLS[symbol],safe=''),params={'range':window,'interval':interval},
                             headers={'User-Agent':'Mozilla/5.0 (compatible; AliceLabs Research)'},timeout=16)
            res.raise_for_status()
            d=res.json()['chart']['result'][0]
            assert d['meta']['symbol']==SYMBOLS[symbol]
            q=d['indicators']['quote'][0]
            a=sorted({t:p for t,p in zip(d['timestamp'],q['close']) if p and p>0 and
                      math.isfinite(p) and (daily or t%3600==0) and t+(86400 if daily else 3600)<=NOW}.items())
            if len(a)<800: raise ValueError('insufficient series')
            print(symbol,interval,window,len(a),flush=True)
            return np.array(a)
        except Exception as err:
            print('data unavailable',symbol,interval,window,type(err).__name__,getattr(locals().get('res'),'status_code',None))
            if getattr(locals().get('res'),'status_code',None) in (401,403,429): break
    return None

def feature(prices,t):
    r=np.diff(np.log(prices[-25:]))
    v=max(1e-7,float(np.sqrt(np.mean(r*r))))
    phi=(int(t)//3600+1)*math.pi/12
    return np.clip([r[-1]/v,r[-3:].sum()/v/np.sqrt(3),r[-6:].sum()/v/np.sqrt(6),
                    r[-12:].sum()/v/np.sqrt(12),r.sum()/v/np.sqrt(24),
                    np.sqrt(np.mean(r[-4:]**2))/v-1,np.tanh(np.log(v)+6),
                    np.sin(phi),np.cos(phi),np.sign(r[-1])*np.sign(r[-2])],-4,4)

def daily_view(a):
    if a is None:return None
    times,p=a.T
    r=np.diff(np.log(p))
    def features(i):
        z=r[i-20:i]
        scale=max(1e-7,np.std(z))
        return [z[-1]/scale,z[-5:].mean()/scale,z.mean()/scale,math.log(scale)]
    X=np.array([features(i) for i in range(20,len(p)-1)])
    y=(r[20:]>0).astype(int)
    split=int(.8*len(y))
    clf=LogisticRegression(C=.15).fit(X[:split],y[:split])
    scores=clf.predict_proba(X[split:])[:,1]
    return dict(start=int(times[0]),end=int(times[-1]),bars=len(p),holdout=len(scores),
                hits=int(((scores>.5)==y[split:]).sum()),majority=int(max(y[split:].sum(),len(scores)-y[split:].sum())),
                p=float(clf.predict_proba([features(len(p)-1)])[0,1]))

def x_tree(n):
    if 'leaf' in n:return n['leaf']
    kids={c['nodeid']:c for c in n['children']}
    return [int(n['split'][1:]),n['split_condition'],x_tree(kids[n['yes']]),x_tree(kids[n['no']])]

def l_tree(n):
    if 'leaf_value' in n:return n['leaf_value']
    return [n['split_feature'],n['threshold'],l_tree(n['left_child']),l_tree(n['right_child'])]

def evaluate(q,y,returns,fee):
    active=(np.abs(q-.5)>=.05)
    pnl=np.where(active,np.where(q>.5,1,-1)*returns*1e4-fee,0)
    wealth=np.cumprod(1+pnl/10000)
    draw=1-wealth/np.maximum.accumulate(np.r_[1,wealth])[1:]
    return dict(n=len(y),hits=int(((q>.5)==y).sum()),brier=float(np.mean((q-y)**2)),
                selected=int(active.sum()),wins=int((((q>.5)==y)&active).sum()),
                netBps=float(pnl.sum()),drawdown=float(np.max(draw)),netReturn=float(wealth[-1]-1))

def train(s,hour,day):
    torch.manual_seed(1907)
    times,p=hour.T
    f=np.array([feature(p[i-24:i+1],times[i]) for i in range(24,len(p))])
    # The last 24 observations can span a weekend. The last six returns and target must be continuous.
    idx=np.array([i for i in range(31,len(p)-1) if times[i+1]-times[i-6]==7*3600])
    X=f[idx-24]
    seq=np.stack([f[i-31:i-23] for i in idx]).astype('float32')
    rets=p[idx+1]/p[idx]-1
    y=(rets>0).astype(int)
    n=int(.78*len(y))
    if n<450:raise ValueError('not enough consecutive hours')
    a,b=X[:n],y[:n]
    print('Training',s,n,len(y)-n)
    xgb=XGBClassifier(n_estimators=22,max_depth=3,learning_rate=.09,min_child_weight=10,reg_lambda=5,
        base_score=.5,random_state=21,n_jobs=1).fit(a,b)
    lgb=LGBMClassifier(n_estimators=22,max_depth=3,num_leaves=7,learning_rate=.09,min_child_samples=50,
        reg_lambda=5,n_jobs=1,random_state=21,verbosity=-1).fit(a,b)
    cat=CatBoostClassifier(iterations=22,depth=3,learning_rate=.09,l2_leaf_reg=5,thread_count=1,
        random_seed=21,allow_writing_files=False,verbose=False).fit(a,b)
    cat.save_model('cat.json',format='json')
    raw=json.loads(Path('cat.json').read_text())
    cm=[[[[u['float_feature_index'],u['border']] for u in t['splits']],t['leaf_values']] for t in raw['oblivious_trees']]
    scale,bias=cat.get_scale_and_bias()
    rnn=nn.LSTM(10,8,batch_first=True)
    head=nn.Linear(8,1)
    def run(z):return head(rnn(z)[0][:,-1,:]).flatten()
    opt=torch.optim.Adam(list(rnn.parameters())+list(head.parameters()),lr=.008,weight_decay=.001)
    sx=torch.from_numpy(seq);sy=torch.tensor(y,dtype=torch.float32)
    for epoch in range(6):
        for batch in torch.randperm(n).split(128):
            opt.zero_grad()
            loss=nn.functional.binary_cross_entropy_with_logits(run(sx[batch]),sy[batch])
            loss.backward();opt.step()
    with torch.no_grad(): neural=torch.sigmoid(run(sx[n:])).numpy().astype(float)
    # Volatility regimes. Filter forward only, never Viterbi-smooth the evaluation period.
    cols=[5,6]
    model=GaussianHMM(n_components=2,covariance_type='diag',n_iter=35,random_state=14,min_covar=.0001)
    model.fit(a[:,cols])
    hmm={'start':model.startprob_.tolist(),'trans':model.transmat_.tolist(),'means':model.means_.tolist(),
         'variance':np.diagonal(model.covars_,axis1=1,axis2=2).tolist()}
    hmm['quiet']=int(np.argmin(model.means_[:,1]))
    preds={'XGBoost':xgb.predict_proba(X[n:])[:,1].astype(float),
           'LightGBM':lgb.predict_proba(X[n:])[:,1],'CatBoost':cat.predict_proba(X[n:])[:,1],'LSTM':neural}
    preds['pool']=np.mean(list(preds.values()),axis=0)
    # One-hour binary classification treats flat returns as non-up. Disclose ties separately.
    trial, probes = fit_trial(seq, rets, n, times[idx]+3600, preds["pool"], COST[s])
    print("TRIAL", s, json.dumps(trial["test"]["Blend"]), "control", json.dumps(trial["test"]["Pool"]))
    flat=int((rets[n:]==0).sum())
    nonflat=rets[n:]!=0
    committee,checks=fit_specialists(X,rets,times[idx]+3600,n,COST[s])
    print('SPECIALISTS',s,committee["summary"])
    obj=dict(schema=1,committee=committee,trial=trial,symbol=s,created=NOW,start=int(times[0]),end=int(times[-1]),bars=len(p),training=n,
        testStart=int(times[idx[n]]+3600),testEnd=int(times[idx[-1]]+7200),fee=COST[s],
        daily=daily_view(day),flat=flat,dirHits=int((((preds['pool']>.5)==y[n:])&nonflat).sum()),up=int(y[n:].sum()),alwaysUp=bool(b.mean()>.5),
        results={k:evaluate(v,y[n:],rets[n:],COST[s]) for k,v in preds.items()},
        xgb=[x_tree(json.loads(t)) for t in xgb.get_booster().get_dump(dump_format='json')],
        lgb=[l_tree(t['tree_structure']) for t in lgb.booster_.dump_model()['tree_info']],
        cat=[scale,bias,cm],hmm=hmm,lstm=[v.detach().numpy().tolist() for v in list(rnn.parameters())+list(head.parameters())])
    Path('output/'+s+'.json').write_text(json.dumps(obj,allow_nan=False,separators=(',',':')))
    Path('probe-'+s+'.json').write_text(json.dumps([dict(specialists=checks[j].tolist(),x=seq[n+j].tolist(),bars=[{'time':int(t),'close':float(c)} for t,c in hour[idx[n+j]-31:idx[n+j]+1]],trial={k:float(v[j]) for k,v in probes.items()},pred={k:float(v[j]) for k,v in preds.items()}) for j in [0,13,27,len(y)-n-1]]))
    print(s,json.dumps(obj['results']['pool']),flush=True)

if __name__=='__main__':
    ok=0
    for s in SYMBOLS:
        try:
            h=history(s,False)
            if h is not None:
                train(s,h,history(s,True));ok+=1
        except Exception: traceback.print_exc()
    if ok!=len(SYMBOLS):raise RuntimeError(f'Completed {ok} of {len(SYMBOLS)}')
