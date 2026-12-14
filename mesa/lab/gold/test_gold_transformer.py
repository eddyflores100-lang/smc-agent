import unittest
import numpy as np
from scipy.special import expit
from gold_transformer import PatchTransformer,tensors,event_features
from gold_spot import examples
from test_gold_spot import bars
from tempfile import NamedTemporaryFile
class TestTransformer(unittest.TestCase):
    def test_attention_gradients(self):
        r=np.random.default_rng(7); x=r.normal(size=(3,6,36));y=np.array([1,0,1])
        m=PatchTransformer();g=m.grads(x,y)
        def loss():
            l=m.forward(x)[0]; return np.logaddexp(0,l).mean()-(l*y).mean()
        for k in ('q','k','v','pos','embed','o','f','g','last','bias'):
            i=np.unravel_index(np.argmax(np.abs(g[k])),g[k].shape)
            v=m.p[k][i];m.p[k][i]=v+1e-5;hi=loss();m.p[k][i]=v-1e-5;lo=loss();m.p[k][i]=v
            self.assertAlmostEqual((hi-lo)/2e-5,g[k][i],places=6)
    def test_future_data_unchanged(self):
        r=bars();*_,t=examples(r); x,_=tensors(r,t)
        idx=next(i for i,row in enumerate(r) if row[0]==t[11])
        t0,b,c,a,d=r[idx];r[idx]=(t0,b,c+5,a,d+5)
        y,_=tensors(r,t)
        np.testing.assert_array_equal(x[:12],y[:12])
    def test_calendar_dates(self):
        with NamedTemporaryFile(mode='w',suffix='.csv') as f:
            f.write('event_utc,known_from_utc\n7200,3600\n');f.flush()
            x=event_features(f.name,np.array([0,3600,7200]))
            self.assertEqual(x.tolist(),[[0,0,0],[0,0,1],[0,1,0]])
if __name__=='__main__':unittest.main()
