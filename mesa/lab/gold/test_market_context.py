import datetime as dt
import unittest
from market_context import eur_usd, tokenized_gold

STAMP=dt.datetime(2026,12,14,17,tzinfo=dt.timezone.utc)
class MarketTest(unittest.TestCase):
    def test_fx_public_and_date(self):
        def api(req):
            self.assertFalse(req.headers)
            return dict(date="2026-12-14",base="EUR",quote="USD",rate=1.08)
        self.assertTrue(eur_usd(STAMP,api)["data"]["not_spot_gold"])
        self.assertEqual(eur_usd(STAMP-dt.timedelta(days=1),api)["state"],"unavailable")
    def test_coins_demo_header_and_redaction(self):
        self.assertEqual(tokenized_gold(STAMP,env={})["state"],"not_configured")
        def api(req):
            self.assertEqual(req.get_header("X-cg-demo-api-key"),"abc")
            return {k:dict(usd=4100,last_updated_at=STAMP.timestamp()) for k in ('pax-gold','tether-gold')}
        self.assertEqual(len(tokenized_gold(STAMP,api,{"COINGECKO_API_KEY":"abc"})["data"]),2)
        def fail(req):
            raise RuntimeError(str(req.headers))
        self.assertNotIn("abc",str(tokenized_gold(STAMP,fail,{"COINGECKO_API_KEY":"abc"})))
