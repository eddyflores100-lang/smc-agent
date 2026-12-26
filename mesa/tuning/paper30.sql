-- paper30-v3. Existing installations already have these tables and triggers.
CREATE TABLE IF NOT EXISTS paper30_audit (
 slot INTEGER PRIMARY KEY CHECK(slot%1800=0),
 issued INTEGER NOT NULL, version TEXT NOT NULL,
 state TEXT NOT NULL, reason TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS paper30_forecasts (
 slot INTEGER PRIMARY KEY CHECK(slot%1800=0),
 issued INTEGER NOT NULL CHECK(issued BETWEEN slot AND slot+90),
 target INTEGER NOT NULL CHECK(target=slot+1800),
 version TEXT NOT NULL, feature_bucket TEXT NOT NULL,
 base REAL NOT NULL CHECK(base>0), spread_bps REAL NOT NULL,
 momentum30_bps REAL NOT NULL, trained_n INTEGER NOT NULL,
 predicted REAL, p_up REAL, direction INTEGER, state TEXT NOT NULL,
 CHECK(p_up IS NULL OR p_up BETWEEN 0 AND 1)
);

CREATE TABLE IF NOT EXISTS paper30_results (
 slot INTEGER PRIMARY KEY REFERENCES paper30_forecasts(slot),
 target INTEGER NOT NULL, evaluated INTEGER NOT NULL,
 state TEXT NOT NULL CHECK(state IN ('resolved','excluded')),
 reason TEXT NOT NULL, actual REAL, return_bps REAL, actual_direction INTEGER, actual_up INTEGER,
 absolute_error REAL, baseline_absolute_error REAL, directional_error INTEGER, brier REAL
);

CREATE TABLE IF NOT EXISTS paper30_pending(slot INTEGER PRIMARY KEY REFERENCES paper30_forecasts(slot),target INTEGER NOT NULL UNIQUE);

CREATE INDEX IF NOT EXISTS paper30_target ON paper30_forecasts(target);

CREATE INDEX IF NOT EXISTS paper30_training ON paper30_forecasts(version,feature_bucket,target DESC);

CREATE TRIGGER IF NOT EXISTS paper30_queue AFTER INSERT ON paper30_forecasts BEGIN
 INSERT INTO paper30_pending(slot,target) VALUES(NEW.slot,NEW.target);
END;

CREATE TRIGGER IF NOT EXISTS paper30_settled AFTER INSERT ON paper30_results BEGIN
 DELETE FROM paper30_pending WHERE slot=NEW.slot;
END;

CREATE TRIGGER IF NOT EXISTS paper30_audit_no_update BEFORE UPDATE ON paper30_audit BEGIN SELECT RAISE(ABORT,'immutable audit'); END;

CREATE TRIGGER IF NOT EXISTS paper30_audit_no_delete BEFORE DELETE ON paper30_audit BEGIN SELECT RAISE(ABORT,'immutable audit'); END;

CREATE TRIGGER IF NOT EXISTS paper30_forecast_no_update BEFORE UPDATE ON paper30_forecasts BEGIN SELECT RAISE(ABORT,'immutable forecast'); END;

CREATE TRIGGER IF NOT EXISTS paper30_forecast_no_delete BEFORE DELETE ON paper30_forecasts BEGIN SELECT RAISE(ABORT,'immutable forecast'); END;

CREATE TRIGGER IF NOT EXISTS paper30_result_no_update BEFORE UPDATE ON paper30_results BEGIN SELECT RAISE(ABORT,'immutable result'); END;

CREATE TRIGGER IF NOT EXISTS paper30_result_no_delete BEFORE DELETE ON paper30_results BEGIN SELECT RAISE(ABORT,'immutable result'); END;
