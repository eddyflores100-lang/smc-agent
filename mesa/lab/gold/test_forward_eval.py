import unittest
import numpy as np
from forward_eval import assess, samples

def rows(n):
    return [(t*3600,100+t,101+t,102+t,103+t) for t in range(n)]

class ForwardTests(unittest.TestCase):
    def test_nonoverlap_and_spread(self):
        t,e,y,l,s=samples(rows(60),4)
        self.assertTrue(np.all(np.diff(t)>=4*3600))
        self.assertTrue(np.all(e-t==4*3600))
        self.assertTrue(np.all(y==1))
        self.assertAlmostEqual(l[0],2/125*1e4)
        self.assertAlmostEqual(s[0],-6/125*1e4)
    def test_h4_no_gaps(self):
        a=rows(60); del a[27]
        t,*_=samples(a,4)
        self.assertNotIn(24*3600,t)
        self.assertNotIn(28*3600,t)
        self.assertIn(32*3600,t)
    def test_duplicate_cross(self):
        a=rows(60)
        with self.assertRaises(ValueError): samples(a+[a[25]],1)
        a[25]=(25*3600,100,101,2,3)
        with self.assertRaises(ValueError): samples(a,1)
    def test_insufficient(self):
        self.assertEqual(assess(rows(60),40*3600,4,1)["status"],"insufficient_data")
