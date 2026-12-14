import json
import unittest
from urllib.error import HTTPError
from provider_probe import check, req
class ProbeTests(unittest.TestCase):
    def test_missing_no_call(self):
        self.assertTrue(all(v=="not_configured" for v in check({},lambda r:self.fail()).values()))
    def test_metadata_redacted(self):
        x=check({"HF_TOKEN":"private-token"},lambda r:{"name":"private-name"})
        self.assertEqual(x["HF_TOKEN"],"ok_metadata")
        self.assertNotIn("private",json.dumps(x))
    def test_query_only_for_serpapi_fixed_origin(self):
        def redir(r):
            self.assertTrue(r.full_url.startswith("https://serpapi.com/account.json?"))
            raise HTTPError(r.full_url,302,"secret",{},None)
        self.assertEqual(check({"SERPAPI_API_KEY":"secret"},redir)["SERPAPI_API_KEY"],"redirect_blocked")
