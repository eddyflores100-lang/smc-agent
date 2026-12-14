"""Nested monthly comparison for predicting magnitude, not return direction."""
import argparse,json, numpy as np
from historical_replay import read_csv,build,events,stamp,train
def run(D):
 t,e,L,S,base,end,y,X=D; y=np.abs(y)
 res={}
 for yr in range(2023,2027):
  alltrue=[];pred={k:[] for k in ('price_only','session_volatility','spread','official_releases','market_rebuilt','geopolitical_rebuilt')}
  choices=dict(zip(pred,(4,8,10,13,19,31)))
  for mo in range(1,13):
   a=stamp(yr,mo);b=stamp(yr+1) if mo==12 else stamp(yr,mo+1)
   if b>e[-1]+7*86400:continue
   fit=(e<=a); test=(t>=a)&(e<=b)
   if fit.sum()<150 or test.sum()<12:continue
   alltrue.extend(y[test])
   for k,c in choices.items():
    if X.shape[1]<c:continue
    p=train(X,y,fit,c).predict(X[test,:c]).clip(min=0)
    pred[k].extend(p)
  res[yr]={'n':len(alltrue),'mean_abs_error_bps':{k:round(float(np.abs(np.asarray(v)-alltrue).mean()*1e4),3) for k,v in pred.items() if v}}
 return res
if __name__=='__main__':
 p=argparse.ArgumentParser(description=__doc__);p.add_argument('--calendar',required=True);p.add_argument('--external',nargs=3);p.add_argument('files',nargs='+');a=p.parse_args()
 print(json.dumps(run(build([r for f in a.files for r in read_csv(f)],events(a.calendar),a.external)),indent=2))
