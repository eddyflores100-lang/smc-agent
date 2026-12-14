import datetime as dt
import unittest
from search_news import collect

NOW=dt.datetime(2026,12,14,17,tzinfo=dt.timezone.utc)
class SearchTest(unittest.TestCase):
    def test_missing_key_sends_nothing(self):
        self.assertEqual(collect("tavily",NOW,{},lambda r: self.fail())["state"],"not_configured")
    def test_tavily_keeps_only_article_provenance(self):
        def get(req):
            self.assertEqual(req.get_header("Authorization"),"Bearer demo")
            return {"results":[{"title":"Gold", "url":"https://example.com/gold?q=tracking"},
                               {"title":"Future","url":"https://example.com/future",
                                "published_date":"2027-01-01T00:00:00Z"}]}
        out=collect("tavily",NOW,{"TAVILY_API_KEY":"demo"},get)
        self.assertEqual([x["url"] for x in out["data"]],["https://example.com/gold"])
        self.assertNotIn("published_at",out["data"][0])
    def test_serpapi_groups_and_cleans_errors(self):
        data={"news_results":[{"stories":[{"title":"Gold","link":"https://example.com/story",
                "iso_date":"2026-12-14T14:55:00Z"}]}]}
        out=collect("serpapi",NOW,{"SERPAPI_API_KEY":"demo"},lambda r:data)
        self.assertIn("14:55",out["data"][0]["published_at"])
        def fail(req):
            raise RuntimeError(req.full_url)
        self.assertNotIn("demo",str(collect("serpapi",NOW,{"SERPAPI_API_KEY":"demo"},fail)))
