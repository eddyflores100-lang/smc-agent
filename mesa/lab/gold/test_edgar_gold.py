import datetime as dt
import unittest
from edgar_gold import collect
NOW=dt.datetime(2026,12,14,17,tzinfo=dt.timezone.utc)
class EdgarTest(unittest.TestCase):
    def test_partial_failure_and_future_filter(self):
        def get(req):
            if "1222333" in req.full_url:raise TimeoutError
            self.assertIn("AliceLabs",req.get_header("User-agent"))
            return {"cik":"0001278680","tickers":["IAU"],"filings":{"recent":{
                "form":["8-K","10-Q"],"accessionNumber":["0001278680-26-001001","0001278680-26-001002"],
                "primaryDocument":["notice.htm","report.htm"],
                "acceptanceDateTime":["2026-12-15T12:00:00Z","2026-12-14T14:00:00Z"]}}}
        x=collect(NOW,get,lambda _:None)
        self.assertEqual(x["sec_edgar_gld"]["state"],"unavailable")
        self.assertEqual(len(x["sec_edgar_iau"]["data"]),1)
        self.assertIn("/1278680/000127868026001002/report.htm",x["sec_edgar_iau"]["data"][0]["url"])
        self.assertTrue(x["sec_edgar_iau"]["data"][0]["not_spot_gold"])
