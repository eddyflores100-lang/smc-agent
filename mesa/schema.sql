CREATE TABLE IF NOT EXISTS evaluations (symbol TEXT PRIMARY KEY, payload TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS ai_runs (slot TEXT PRIMARY KEY, started INTEGER NOT NULL, status TEXT NOT NULL, details TEXT);

CREATE TABLE IF NOT EXISTS gravity_cache(asset TEXT PRIMARY KEY, created INTEGER NOT NULL, payload TEXT NOT NULL CHECK(json_valid(payload)));
CREATE TABLE IF NOT EXISTS prediction_history(symbol TEXT NOT NULL, at INTEGER NOT NULL, snapshot TEXT NOT NULL CHECK(json_valid(snapshot)), outcome INTEGER, exit_price REAL, PRIMARY KEY(symbol,at)) WITHOUT ROWID;
