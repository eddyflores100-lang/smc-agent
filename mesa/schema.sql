CREATE TABLE IF NOT EXISTS evaluations (symbol TEXT PRIMARY KEY, payload TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS ai_runs (slot TEXT PRIMARY KEY, started INTEGER NOT NULL, status TEXT NOT NULL, details TEXT);

CREATE TABLE IF NOT EXISTS gravity_cache(asset TEXT PRIMARY KEY, created INTEGER NOT NULL, payload TEXT NOT NULL CHECK(json_valid(payload)));
CREATE TABLE IF NOT EXISTS prediction_history(symbol TEXT NOT NULL, at INTEGER NOT NULL, snapshot TEXT NOT NULL CHECK(json_valid(snapshot)), outcome INTEGER, exit_price REAL, PRIMARY KEY(symbol,at)) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS spot_closes(day INTEGER PRIMARY KEY, price REAL NOT NULL CHECK(price>0), seen INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS spot_memory(origin INTEGER PRIMARY KEY, issued INTEGER NOT NULL, base REAL NOT NULL, prediction REAL NOT NULL, raw REAL NOT NULL, context TEXT NOT NULL CHECK(json_valid(context)), target INTEGER, actual REAL, status TEXT NOT NULL DEFAULT 'pending');
CREATE TABLE IF NOT EXISTS spot_sources(stamp TEXT PRIMARY KEY, snapshot TEXT NOT NULL CHECK(json_valid(snapshot)));
