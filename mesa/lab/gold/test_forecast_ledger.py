import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
from forecast_ledger import Ledger

class ForecastLedgerTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.ledger=Ledger(Path(self.tmp.name)/"paper.db")
        self.addCleanup(self.ledger.db.close)

    def forecast(self):
        with patch("forecast_ledger.time.time",return_value=3500):
            return self.ledger.record("alpha",1,3600,.8,data_through=3400,acted=True)

    def test_settlement_integrity_and_report(self):
        pin=self.forecast()
        with patch("forecast_ledger.time.time",return_value=7200):
            self.ledger.settle("alpha",1,3600,121,125,source="fixture")
        r=self.ledger.report(pin)
        score=r["scores"]["alpha"]["H1"]
        self.assertTrue(r["external_checkpoint_verified"])
        self.assertEqual(score["accuracy"],1)
        self.assertAlmostEqual(score["brier"],.04)
        self.ledger.db.execute("DELETE FROM events WHERE seq=2")
        with self.assertRaisesRegex(ValueError,"checkpoint"):
            self.ledger.report(r["head"])

    def test_reject_early_and_duplicate(self):
        self.forecast()
        with self.assertRaises(ValueError):
            self.forecast()
        with patch("forecast_ledger.time.time",return_value=7199):
            with self.assertRaises(ValueError):
                self.ledger.settle("alpha",1,3600,121,125,source="fixture")
        with self.assertRaises(ValueError):
            self.ledger.record("alpha",1,3600,.8,data_through=3400,acted=True)

    def test_altered_hash(self):
        self.forecast()
        self.ledger.db.execute("UPDATE events SET payload=replace(payload, 'alpha','beta')")
        with self.assertRaisesRegex(ValueError,"chain"):
            self.ledger.report()
