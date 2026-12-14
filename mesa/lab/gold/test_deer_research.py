import json
from pathlib import Path
import os
import unittest
from unittest.mock import patch

from deer_research import clean_response, config_for, run

RADAR = {"schema":"smc-gold-radar/1","asset":"XAU/USD","collected_at":"2026-12-14T17:00:00Z","sources":{
    "bls_cpi":{"state":"ok","data":{"series":"CPI","observations":[{"period":"2026-11","value":123}],
        "token":"NEVER_SEND_ME","url":"https://www.bls.gov/?private=NEVER_SEND_ME"}},
    "alfred_DFII10":{"state":"unavailable","error":"NEVER_SEND_ME"},
    "private_other":{"state":"ok","data":{"title":"NEVER_SEND_ME"}}
}}

class TestDeerResearch(unittest.TestCase):
    def test_adapter_with_injected_client(self):
        class Fake:
            def __init__(self, config_path, **kwargs):
                serialized = Path(config_path).read_text()
                assert "secret-value" not in serialized and "$OPENROUTER_API_KEY" in serialized
                assert json.loads(serialized)["tools"] == []
                assert kwargs["subagent_enabled"] is False

            def chat(self, prompt):
                assert "NEVER_SEND_ME" not in prompt and "2026-11" in prompt
                return '{"observaciones":[{"texto":"BLS publicó una observación.","fuentes":["bls_cpi"]}]}'
        with patch.dict(os.environ,{"OPENROUTER_API_KEY":"secret-value","SMC_OPENROUTER_MODEL":"openrouter/free"}):
            result = run(RADAR,"openrouter",Fake)
        self.assertFalse(result["signals_enabled"])
        self.assertEqual(result["observaciones"][0]["fuentes"],["bls_cpi"])

    def test_reject_unknown_evidence(self):
        with self.assertRaises(ValueError):
            clean_response('{"observaciones":[{"texto":"x","fuentes":["fake"]}]}',{})

    def test_reject_paid_or_no_key(self):
        for env in [{}, {"OPENROUTER_API_KEY":"secret","SMC_OPENROUTER_MODEL":"google/paid"}]:
            with self.assertRaises(ValueError):
                config_for("openrouter",env)

    def test_direct_gemini_opt_in(self):
        with self.assertRaises(ValueError):
            config_for("gemini",{"GEMINI_API_KEY":"key"})
        config = config_for("gemini",{"GEMINI_API_KEY":"key", "SMC_GEMINI_ENABLED":"1", "SMC_GEMINI_MODEL":"gemini-test"})
        self.assertEqual(config["models"][0]["api_key"],"$GEMINI_API_KEY")

if __name__ == "__main__":
    unittest.main()
