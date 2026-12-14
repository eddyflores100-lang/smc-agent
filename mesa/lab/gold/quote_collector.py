"""Read-only provider ingestion; no credentials or order endpoints."""
import argparse
import csv
import math
import sqlite3
import sys
import time

FIELDS = ("timestamp_ms", "bid", "ask")
H1 = ("timestamp", "bid_open", "bid_close", "ask_open", "ask_close")


def ingest(db, rows, now_ms):
    """Commit one batch or nothing. Exact repeats are idempotent."""
    db.execute("""CREATE TABLE IF NOT EXISTS quotes (
        ms INTEGER PRIMARY KEY, bid REAL NOT NULL, ask REAL NOT NULL)""")
    accepted = 0
    with db:
        for r in rows:
            ms = int(r["timestamp_ms"])
            bid, ask = float(r["bid"]), float(r["ask"])
            if not (0 < ms <= now_ms and math.isfinite(bid) and math.isfinite(ask)
                    and 0 < bid <= ask):
                raise ValueError("Invalid or future XAU/USD quote")
            old = db.execute("SELECT bid,ask FROM quotes WHERE ms=?", (ms,)).fetchone()
            if old is not None:
                if old != (bid, ask):
                    raise ValueError("Conflicting quote at the same timestamp")
                continue
            db.execute("INSERT INTO quotes VALUES (?,?,?)", (ms, bid, ask))
            accepted += 1
    return accepted


def hour_bars(db, now_ms):
    """Emit only closed hours with an actual quote in all 60 UTC minutes."""
    hour, minutes, opened, closed = None, set(), None, None
    cutoff = now_ms // 3600000 * 3600000
    for ms, bid, ask in db.execute("SELECT ms,bid,ask FROM quotes WHERE ms<? ORDER BY ms", (cutoff,)):
        key, minute = ms // 3600000, (ms // 60000) % 60
        if key != hour:
            if len(minutes) == 60:
                yield hour * 3600, opened[0], closed[0], opened[1], closed[1]
            hour, minutes, opened = key, set(), (bid, ask)
        minutes.add(minute)
        closed = bid, ask
    if len(minutes) == 60:
        yield hour * 3600, opened[0], closed[0], opened[1], closed[1]


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("db", help="Dedicated private XAU/USD source database")
    p.add_argument("action", choices=("append", "export-h1"))
    p.add_argument("--csv", help="Provider-exported XAU/USD CSV for append")
    args = p.parse_args()
    if bool(args.csv) != (args.action == "append"):
        p.error("Provide --csv only for append")
    with sqlite3.connect(args.db) as db:
        now = time.time_ns() // 1_000_000
        if args.csv:
            with open(args.csv, newline="", encoding="utf-8-sig") as f:
                rows = csv.DictReader(f)
                if rows.fieldnames != list(FIELDS):
                    p.error("Expected CSV header: timestamp_ms,bid,ask")
                print(f"New quotes: {ingest(db, rows, now)}")
        else:
            out = csv.writer(sys.stdout)
            out.writerow(H1)
            out.writerows(hour_bars(db, now))


if __name__ == "__main__":
    main()
