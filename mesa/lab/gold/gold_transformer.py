"""XAU/USD H1 patch Transformer, independently implemented; research only."""
import argparse,datetime as dt,json,re,csv
from pathlib import Path
import numpy as np
from scipy.special import expit,softmax
from sklearn.linear_model import LogisticRegression
from gold_spot import examples,metrics,read_csv

class PatchTransformer:
    def __init__(self, width=16, seed=26):
        self.rng=np.random.default_rng(seed); self.width=width
        self.p={}
        for k,a,b in [('embed',36,width),('pos',6,width),('q',width,width),('k',width,width),
                      ('v',width,width),('o',width,width),('f',width,width*2),('g',width*2,width),('last',width,1)]:
            self.p[k]=self.rng.normal(0,(.04 if k=='pos' else (.7/a**.5)),(a,b))
        self.p['bias']=np.zeros(1)
    def forward(self,x):
        p=self.p; h=x@p['embed']+p['pos']
        q=h@p['q'];k=h@p['k'];v=h@p['v']; scale=self.width**.5
        a=softmax(q@k.swapaxes(1,2)/scale,axis=-1)
        u=a@v; z=h+u@p['o']; ff=np.tanh(z@p['f']); out=z+ff@p['g']
        l=out.mean(axis=1); logits=(l@p['last']+p['bias']).ravel()
        return logits,(h,q,k,v,a,u,z,ff,l)
    def grads(self,x,y):
        pred,(h,q,k,v,a,u,z,f,l)=self.forward(x);p=self.p
        outer=lambda u,v: u.reshape(-1,u.shape[-1]).T@v.reshape(-1,v.shape[-1])
        d=((expit(pred)-y)/len(y))[:,None]
        g={'last':l.T@d,'bias':d.sum(axis=0)}
        e=np.broadcast_to((d@p['last'].T)[:,None,:]/z.shape[1],z.shape)
        g['g']=outer(f,e);df=(e@p['g'].T)*(1-f*f)
        g['f']=outer(z,df);dz=e+df@p['f'].T
        g['o']=outer(u,dz);du=dz@p['o'].T
        da=du@v.swapaxes(1,2);ds=a*(da-(da*a).sum(axis=-1,keepdims=True))/self.width**.5
        dq=ds@k;dk=ds.swapaxes(1,2)@q;dv=a.swapaxes(1,2)@du
        g.update(q=outer(h,dq),k=outer(h,dk),v=outer(h,dv))
        dh=dz+dq@p['q'].T+dk@p['k'].T+dv@p['v'].T
        g['embed']=outer(x,dh);g['pos']=dh.sum(axis=0)
        return g
    def fit(self,x,y,epochs=12):
        self.mu=x.mean(axis=(0,1));self.sd=np.maximum(x.std(axis=(0,1)),1e-6)
        x=np.clip((x-self.mu)/self.sd,-6,6)
        v={k:np.zeros_like(w) for k,w in self.p.items()}; m={k:w.copy() for k,w in v.items()}
        t=0
        for _ in range(epochs):
            for batch in np.array_split(self.rng.permutation(len(y)),max(1,len(y)//96)):
                t+=1;g=self.grads(x[batch],y[batch])
                for k,w in self.p.items():
                    d=np.clip(g[k]+.001*w,-1,1);m[k]=.9*m[k]+.1*d;v[k]=.999*v[k]+.001*d*d
                    w-=.0015*(m[k]/(1-.9**t))/(np.sqrt(v[k]/(1-.999**t))+1e-8)
        return self
    def predict(self,x):
        return np.clip(self.forward(np.clip((x-self.mu)/self.sd,-6,6))[0],-8,8)

def tensors(rows,T):
    a=np.array(sorted(rows));at={int(t):i for i,t in enumerate(a[:,0])}
    mid=(a[:,2]+a[:,4])/2; ll=np.log(mid); r=np.diff(ll,prepend=ll[0])
    f=np.zeros((len(a),9))
    for i,(t,bo,bc,ao,ac) in enumerate(a):
        s=max(0,i-23); q=r[s:i+1].copy()
        # Return across a market closure is not an hourly return.
        if i>0 and t-a[i-1,0]!=3600:r[i]=0.;q[-1]=0.
        h=(t//3600)%24
        v=max(1e-7,np.std(q))
        f[i]=[r[i]/v,r[max(0,i-2):i+1].sum()/v,np.log(v),(ac-bc)/mid[i],
              np.log((bc+ac)/(bo+ao)),np.sin(h*np.pi/12),np.cos(h*np.pi/12),
              np.std(q[-6:])/v,float(i>0 and t-a[i-1,0]!=3600)]
    j=np.array([at[int(t)] for t in T]); z=[f[i-24:i].reshape(6,36) for i in j]
    e9=e21=mid[0];state=np.zeros(len(a),dtype=int)
    for i,o in enumerate(mid):
        e9+=.2*(o-e9);e21+=(2/22)*(o-e21)
        state[i]=int(e9>e21)*2+int(r[i]>0)
    return np.array(z),state[j-1]

def iso(t):return dt.datetime.fromtimestamp(t,dt.timezone.utc).isoformat()

def macro_features(folder,T):
    # Current-vintage FRED daily observations; deliberately lag 7 calendar
    # days and label the output exploratory. This is not a vintage replay.
    out=[]
    for key in ('DTWEXBGS','DFII10'):
        series={}
        for day,val in re.findall(r'#?(20\d{2}-\d{2}-\d{2})\|\s*(-?\d+(?:\.\d+)?)',Path(folder,key+'.txt').read_text()):
            series[int(dt.datetime.fromisoformat(day).replace(tzinfo=dt.timezone.utc).timestamp())]=float(val)
        dates=np.array(sorted(series)); values=np.array([series[d] for d in dates])
        i=np.searchsorted(dates,T-7*86400,side='right')-1
        if len(dates)<100 or i.min()<5 or np.max(T-dates[i])>16*86400:raise ValueError('Incomplete or stale macro history: '+key)
        out.extend((values[i]-values[i-1],values[i]-values[i-5]))
    return np.column_stack(out)

def event_features(path,T):
    # Only use archived calendar rows whose publication time is known.
    with open(path,newline='') as f:
        rows=list(csv.DictReader(f))
    if not rows:raise ValueError('Empty event archive')
    rows=[(int(r['event_utc']),int(r['known_from_utc'])) for r in rows]
    if any(k>t for t,k in rows):raise ValueError('Event was not known at its scheduled time')
    return np.array([[any(k<=t and lo<=e-t<hi for e,k in rows) for lo,hi in ((-7200,0),(0,3600),(3600,10800))] for t in T],dtype=float)

def evaluate(rows,cutoff,slip,macro_dir=None,event_csv=None):
    X,y,L,S,T=examples(rows); Z,state=tensors(rows,T)
    b=int(np.searchsorted(T,cutoff)); n=len(T)
    if n-b<200:raise ValueError('At least 200 untouched test hours required.')
    a=int(b*.68); c=int(b*.84)
    tr=slice(None,a-1); cal=slice(a,c-1); gate=slice(c,b-1); hold=slice(b,None)
    transformer=PatchTransformer().fit(Z[tr],y[tr])
    # Separate comparison: Laplace/Beta-smoothed direction conditioned on
    # trend and last direction (ideas from AliceLabs' prior gold research).
    up=np.bincount(state[tr],weights=y[tr],minlength=4)
    counts=np.bincount(state[tr],minlength=4)
    markov=np.clip((up+5)/(counts+10),1e-6,1-1e-6)[state]
    logistic=LogisticRegression(C=.2).fit(X[tr],y[tr])
    ml=transformer.predict(Z); bay=np.log(markov/(1-markov)); logi=logistic.decision_function(X)
    allx=np.column_stack((ml,bay,logi))
    models={'transformer':allx[:,[0]],'bayes_ema':allx[:,[1]],'logistic':allx[:,[2]],'fusion':allx}
    if macro_dir:
        models['fusion_macro']=np.column_stack((allx,macro_features(macro_dir,T)))
    if event_csv:
        models['fusion_calendar']=np.column_stack((models.get('fusion_macro',allx),event_features(event_csv,T)))
    result={}
    for name,features in models.items():
        clf=LogisticRegression(C=.2).fit(features[cal],y[cal])
        score=clf.predict_proba(features)[:,1]
        y0=y[gate];v=[(q,metrics(score[gate],y0,L[gate],S[gate],q,slip)) for q in (.0,.02,.04,.06,.08,.1,.12,.15,.2)]
        eligible=[(q,m) for q,m in v if m['signals']>=75 and m['coverage_pct']>=5 and m['net_bps']>0]
        q,fit=max(eligible,key=lambda x:x[1]['net_bps']) if eligible else (1.,None)
        report=metrics(score[hold],y[hold],L[hold],S[hold],q,slip)
        report['brier']=float(np.mean((score[hold]-y[hold])**2))
        result[name]={'threshold':q if fit else None,'validation':fit,'test':report}
    baseline=np.full(n-b,float(y[tr].mean()>.5))
    result['majority']={'test':metrics(baseline,y[hold],L[hold],S[hold],0,slip)}
    return dict(asset='XAU/USD spot',simulated=True,train=a-1,calibration=c-a-1,threshold_validation=b-c-1,
                test=n-b,test_utc=[iso(T[b]),iso(T[-1])],slip_bps=slip,macro_vintage='current vintage, seven-day lag; exploratory' if macro_dir else None,calendar_evaluated=bool(event_csv),models=result)

if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--csv',required=True);p.add_argument('--cutoff',default='2026-10-01')
    p.add_argument('--slip-bps',type=float,default=1);p.add_argument('--macro-dir');p.add_argument('--event-csv')
    a=p.parse_args()
    if a.slip_bps<0:p.error('Negative cost')
    t=dt.datetime.fromisoformat(a.cutoff).replace(tzinfo=dt.timezone.utc).timestamp()
    print(json.dumps(evaluate(read_csv(a.csv),t,a.slip_bps,a.macro_dir,a.event_csv),indent=2))
