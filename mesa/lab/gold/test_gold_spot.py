import unittest
import numpy as np
from gold_spot import examples,metrics,run
def bars():
    rng=np.random.default_rng(17)
    p=2100*np.exp(np.cumsum(rng.normal(0,.001,2600)))
    t=1704067200
    return [(t+i*3600,p[i-1]-.1,p[i]-.1,p[i-1]+.1,p[i]+.1) for i in range(1,len(p))]
class GoldTest(unittest.TestCase):
    def test_cost_and_abstention(self):
        y=np.array([1,0]);x=np.array([2.,-3.]);z=np.array([-3.,2.])
        self.assertEqual(metrics(np.array([.9,.1]),y,x,z,.2,1)['net_bps'],2)
        self.assertEqual(metrics(np.array([.51,.49]),y,x,z,.2,1)['signals'],0)
    def test_future_price_does_not_change_signal_features(self):
        r=bars(); x,*_=examples(r); t,b,c,a,d=r[30]
        r[30]=(t,b,c+1,a,d+1); xx,*_=examples(r)
        np.testing.assert_array_equal(x[5],xx[5])
    def test_pipeline(self):
        z=run(bars()); self.assertEqual(z['instrument'],'XAU/USD')
        self.assertGreater(z['split']['holdout'],300)
        self.assertEqual(set(z['models']),{'logistic','hist_gradient','majority_direction','previous_bar_direction'})
if __name__=='__main__':unittest.main()
