"""Offline training only. Every label is settled before its fold boundary."""
import json,calendar
import numpy as np
import sklearn
from sklearn.linear_model import LogisticRegression
from sklearn.ensemble import GradientBoostingClassifier

def jan(y):
    return calendar.timegm((y,1,1,0,0,0))

def vector(rows):
    return np.asarray([r['x'] for r in rows],dtype=np.float64)
def logits(X, y, c):
    return LogisticRegression(C=c,max_iter=1500,solver='lbfgs',tol=1e-7).fit(X,y)
def weights(m):
    return [m.intercept_[0],*m.coef_[0]]
def tree(est):
    t=est.tree_
    return [[int(t.feature[i]),float(t.threshold[i]),int(t.children_left[i]),int(t.children_right[i])]
            if t.feature[i]>=0 else [-1,float(t.value[i,0,0])] for i in range(t.node_count)]

def main():
    train=[];valid=[]
    with open('examples.jsonl') as stream:
        for line in stream:
            row=json.loads(line)
            if row['t']>=jan(2025): break
            if row['t']+2190<jan(2024):train.append(row)
            elif row['t']>=jan(2024) and row['t']+2190<jan(2025):valid.append(row)
    assert len(train)>35000 and len(valid)>8000
    X=vector(train+valid)
    n=len(train)
    assert X.shape[1]==32
    centers=X[:n,4:].mean(0)
    scales=np.maximum(1.e-6,X[:n,4:].std(0))
    Z=np.clip((X[:,4:]-centers)/scales,-4,4)
    onehot=np.column_stack([np.eye(k)[X[:,j].astype(int)] for j,k in enumerate([48,48,48,7])])
    linear=np.column_stack([onehot,Z])
    M={'version':'xau-prob-10','train':n,'calibration':len(valid),'lastTrain':train[-1]['t'],
       'lastCal':valid[-1]['t'],'mu':centers.tolist(),'sd':scales.tolist(),'sklearn':sklearn.__version__}
    expected=[]
    for key in ['up','win']:
        y=np.asarray([r['y'][key] for r in train+valid],dtype=int)
        base=logits(linear[:n,:157],y[:n],.02)
        full=logits(linear[:n],y[:n],.02)
        # Fit shallow trees on the original numeric features, including time-bin ordinals.
        g=GradientBoostingClassifier(n_estimators=40,learning_rate=.09,max_depth=2,
            min_samples_leaf=350,subsample=.9,random_state=2190).fit(X[:n],y[:n])
        votes=np.column_stack([base.decision_function(linear[n:,:157]),
                  full.decision_function(linear[n:]),g.decision_function(X[n:])])
        plain=logits(votes[:,0:1],y[n:],.3)
        stack=logits(votes,y[n:],.3)
        calibrated=stack.predict_proba(votes)[:,1]
        expected.append(np.column_stack([plain.predict_proba(votes[:,:1])[:,1],calibrated]))
        M[key]={'basic':weights(base),'full':weights(full),'bias':float(np.log(g.init_.class_prior_[1]/g.init_.class_prior_[0])),
                'lr':g.learning_rate,'trees':[tree(est[0]) for est in g.estimators_],
                'plain':weights(plain),'stack':weights(stack),'rate':float(y[n:].mean()),
                'p25':float(np.quantile(calibrated,.25)), 'p50':float(np.quantile(calibrated,.5))}
    M['risk75']=float(np.quantile(X[n:,25],.75))
    M['er75']=float(np.quantile(X[n:,16],.75))
    np.savetxt('parity.csv',np.column_stack([np.asarray([r['t'] for r in valid]),*expected]),delimiter=',',fmt='%.16g')
    body=json.dumps(M,allow_nan=False,separators=(',',':'))
    with open('learn10/weights.mjs','w') as f:f.write('export default '+body+'\n')
    print('Trained',n,'calibrated',len(valid),'bytes',len(body))
    for i in range(0,len(body),1800):
        print('MODEL10',i,body[i:i+1800])
if __name__=='__main__':main()
