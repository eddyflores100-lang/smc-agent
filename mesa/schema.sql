CREATE TABLE IF NOT EXISTS evaluations (symbol TEXT PRIMARY KEY, payload TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS ai_runs (slot TEXT PRIMARY KEY, started INTEGER NOT NULL, status TEXT NOT NULL, details TEXT);

CREATE TABLE IF NOT EXISTS gravity_cache(asset TEXT PRIMARY KEY, created INTEGER NOT NULL, payload TEXT NOT NULL CHECK(json_valid(payload)));
CREATE TABLE IF NOT EXISTS prediction_history(symbol TEXT NOT NULL, at INTEGER NOT NULL, snapshot TEXT NOT NULL CHECK(json_valid(snapshot)), outcome INTEGER, exit_price REAL, PRIMARY KEY(symbol,at)) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS spot_closes(day INTEGER PRIMARY KEY, price REAL NOT NULL CHECK(price>0), seen INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS spot_memory(origin INTEGER PRIMARY KEY, issued INTEGER NOT NULL, base REAL NOT NULL, prediction REAL NOT NULL, raw REAL NOT NULL, context TEXT NOT NULL CHECK(json_valid(context)), target INTEGER, actual REAL, status TEXT NOT NULL DEFAULT 'pending');
CREATE TABLE IF NOT EXISTS spot_sources(stamp TEXT PRIMARY KEY, snapshot TEXT NOT NULL CHECK(json_valid(snapshot)));

-- Prospective hourly spot observations. No UPDATEs to origins or settlements.
CREATE TABLE IF NOT EXISTS spot_h1_ticks(slot INTEGER PRIMARY KEY, stamp REAL NOT NULL UNIQUE, received INTEGER NOT NULL, bid REAL NOT NULL CHECK(bid>0), ask REAL NOT NULL CHECK(ask>bid), CHECK(slot%300=0 AND received BETWEEN slot AND slot+75 AND stamp BETWEEN slot-35 AND slot+60));
CREATE TABLE IF NOT EXISTS spot_h1_calls(slot INTEGER PRIMARY KEY, issued INTEGER NOT NULL, version TEXT NOT NULL, reason TEXT NOT NULL, side INTEGER CHECK(side IN (-1,1)), selected INTEGER NOT NULL CHECK(selected IN (0,1)), detail TEXT NOT NULL CHECK(json_valid(detail)), CHECK(slot%3600=0 AND issued BETWEEN slot AND slot+90), CHECK(selected=0 OR side IS NOT NULL));
CREATE TABLE IF NOT EXISTS spot_h1_state(id INTEGER PRIMARY KEY CHECK(id=1), checked INTEGER NOT NULL, status TEXT NOT NULL, quote TEXT CHECK(json_valid(quote)));

-- Public exchange snapshots, independent of the legacy USD and XAU books.
CREATE TABLE IF NOT EXISTS flow_ticks (
  version TEXT NOT NULL, pair TEXT NOT NULL, slot INTEGER NOT NULL, stamp REAL NOT NULL,
  issued INTEGER NOT NULL, bid REAL NOT NULL, ask REAL NOT NULL,
  payload TEXT NOT NULL CHECK(json_valid(payload)),
  PRIMARY KEY(version,pair,slot),
  CHECK(slot%300=0 AND issued BETWEEN slot AND slot+90 AND stamp BETWEEN slot-55 AND slot+92 AND stamp<=issued+2),
  CHECK(bid>0 AND ask>bid)
) WITHOUT ROWID;
