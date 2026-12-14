import unittest
import pandas as pd
from external_benchmark import gate
from chronos_adapter import quantiles,load_local

class Model:
    def predict_df(self,frame,**kw):
        self.called=(frame,kw)
        return kw['quantile_levels']

class ExternalTests(unittest.TestCase):
    def test_gate_independent(self):
        x=dict(signals=125,coverage_pct=9,net_bps=21,selected_accuracy_pct=72,weekly_block_mean_net_bps_95=[.1,2])
        self.assertTrue(gate(x,52))
        for k,v in [('signals',9),('selected_accuracy_pct',69),('net_bps',-1),('weekly_block_mean_net_bps_95',[-.1,2])]:
            self.assertFalse(gate(dict(x,**{k:v}),52))
        self.assertFalse(gate(x,73))
    def test_chronos_contract(self):
        rows=pd.DataFrame({'id':['gold','gold'],'timestamp':['2026-01-01T00:00Z','2026-01-01T01:00Z'],'target':[100,101]})
        m=Model();self.assertEqual([.1,.5,.9],quantiles(m,rows,'2026-01-01T02:00Z'))
        self.assertEqual(m.called[1]['prediction_length'],1)
        for cutoff in ('2026-01-01T01:00Z','2026-01-01T04:00Z'):
            with self.assertRaises(ValueError):quantiles(m,rows,cutoff)
        with self.assertRaises(ValueError):load_local('/unavailable-model')
if __name__=='__main__':unittest.main()
