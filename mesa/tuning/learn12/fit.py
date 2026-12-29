"""Fit only through 2024. The five heads share inputs, never labels or coefficients."""
import json
import numpy as np
from sklearn.linear_model import LogisticRegression, Ridge
from sklearn.preprocessing import StandardScaler

t, z, y = zip(*(json.loads(row) for row in open('train12.jsonl')))
assert min(np.diff(t)) >= 1800 and max(t) + 2190 < 1735689600 and len(t) > 40000
scale = StandardScaler().fit(z)
x = np.clip(scale.transform(z), -8, 8)
def arr(a):
    return np.asarray(a).round(11).tolist()
model = dict(n=len(t), last=max(t), mean=arr(scale.mean_), scale=arr(scale.scale_))
for i, name in enumerate(['up', 'buy', 'sell', 'longEV', 'shortEV']):
    label = np.array(y)[:, i]
    if i < 3:
        estimator = LogisticRegression(C=1/8000, class_weight='balanced' if i==0 else None,
                                       max_iter=500, tol=1e-9).fit(x, label)
    else:
        estimator = Ridge(alpha=32000).fit(x, np.clip(label, -2, 2))
    model[name] = arr(np.r_[estimator.intercept_, estimator.coef_.ravel()])
for k, v in model.items():
    print('REPORT12', 'model_'+k, json.dumps({k:v}, separators=(',',':')))
json.dump(model, open('fit12.json','w'), allow_nan=False)
