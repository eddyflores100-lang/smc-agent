import sqlite3
import unittest

from quote_collector import hour_bars, ingest

H = 3600000

def rows(n=60):
    return [dict(timestamp_ms=H + i*60000, bid=2200+i, ask=2200.5+i) for i in range(n)]


class CollectorTest(unittest.TestCase):
    def setUp(self):
        self.db = sqlite3.connect(":memory:")
        self.addCleanup(self.db.close)

    def test_idempotent_and_closed(self):
        self.assertEqual(ingest(self.db, rows(), 2*H), 60)
        self.assertEqual(ingest(self.db, rows(), 2*H), 0)
        self.assertEqual(list(hour_bars(self.db, 2*H-1)), [])
        self.assertEqual(list(hour_bars(self.db, 2*H)), [(3600,2200,2259,2200.5,2259.5)])

    def test_gaps_and_atomic_rejection(self):
        ingest(self.db, rows(59), 2*H)
        with self.assertRaises(ValueError):
            ingest(self.db, rows()[59:] + [dict(timestamp_ms=2*H+1,bid=1,ask=2)], 2*H)
        self.assertEqual(list(hour_bars(self.db, 2*H)), [])
        with self.assertRaises(ValueError):
            ingest(self.db, [dict(timestamp_ms=H,bid=2200,ask=2201)], 2*H)
        with self.assertRaises(ValueError):
            ingest(self.db, [dict(timestamp_ms=2*H,bid=2,ask=1)], 2*H)


if __name__ == "__main__":
    unittest.main()
