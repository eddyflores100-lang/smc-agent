-- Append-only XAU simulation. Never mix research slots with the original calls.
CREATE TABLE IF NOT EXISTS xau_shadow_v1 (
  model TEXT NOT NULL,
  slot INTEGER NOT NULL CHECK(slot % 1800 = 0),
  issued INTEGER NOT NULL CHECK(issued BETWEEN slot AND slot+90),
  minutes INTEGER NOT NULL,
  lag INTEGER NOT NULL,
  state TEXT NOT NULL CHECK(state IN ('selected','filtered','gap')),
  side INTEGER CHECK(side IN (-1,0,1)),
  p REAL CHECK(p BETWEEN 0 AND 1),
  score REAL CHECK(score BETWEEN 0 AND 1),
  CHECK((model='xau-risk-1' AND minutes=60 AND lag=5 AND slot%3600=0) OR
        (model='xau-shadow-1' AND minutes=30 AND lag=0)),
  CHECK((state='gap' AND side IS NULL AND p IS NULL AND score IS NULL) OR
        (state!='gap' AND side IS NOT NULL AND p IS NOT NULL AND score IS NOT NULL)),
  CHECK(state!='selected' OR side IN (-1,1)),
  PRIMARY KEY(model,slot)
) WITHOUT ROWID;

-- Secondary decisions join the exact first tree decision by issue time.
CREATE TABLE IF NOT EXISTS xau_session_v2 (
  slot INTEGER PRIMARY KEY CHECK(slot%1800=0),
  issued INTEGER NOT NULL CHECK(issued BETWEEN slot AND slot+90),
  raw REAL NOT NULL,
  selected INTEGER NOT NULL CHECK(selected IN (0,1))
);

-- Independent, immutable assessment of the session model's buy signals.
CREATE TABLE IF NOT EXISTS xau_buy_v3 (
  slot INTEGER PRIMARY KEY CHECK(slot%1800=0),
  issued INTEGER NOT NULL CHECK(issued BETWEEN slot AND slot+90),
  verdict TEXT NOT NULL CHECK(verdict IN ('keep','drop','wide','both'))
);

-- Independent virtual portfolio. No backfill, no broker writes.
CREATE TABLE IF NOT EXISTS xau_guard_v4(
 slot INTEGER PRIMARY KEY CHECK(slot%1800=0),
 issued INTEGER NOT NULL CHECK(issued BETWEEN slot AND slot+90),
 decided INTEGER NOT NULL CHECK(decided BETWEEN issued AND slot+90),
 spread REAL NOT NULL CHECK(spread>0),
 action TEXT NOT NULL CHECK(action IN ('take','spread','streak','drawdown','pending','missing')),
 streak INTEGER NOT NULL CHECK(streak>=0),
 drawdown REAL NOT NULL CHECK(drawdown>=0)
);

-- V5 learns only from matured buys accepted by the frozen V3 reference.
CREATE TABLE IF NOT EXISTS xau_adapt_v5(
 slot INTEGER PRIMARY KEY CHECK(slot%1800=0),
 issued INTEGER NOT NULL CHECK(issued BETWEEN slot AND slot+90),
 decided INTEGER NOT NULL CHECK(decided BETWEEN issued AND slot+90),
 band INTEGER NOT NULL CHECK(band BETWEEN 0 AND 3),
 n INTEGER NOT NULL CHECK(n>=0),
 score REAL CHECK(score BETWEEN -20 AND 20),
 action TEXT NOT NULL CHECK(action IN ('warmup','take','skip')),
 CHECK((n=0 AND score IS NULL) OR (n>0 AND score IS NOT NULL)),
 CHECK((n<8 AND action='warmup') OR (n>=8 AND action IN ('take','skip')))
);
CREATE TABLE IF NOT EXISTS xau_review_v5(
 saturday INTEGER PRIMARY KEY,
 checked INTEGER NOT NULL CHECK(checked>=saturday AND checked<saturday+54000),
 payload TEXT NOT NULL
);

-- V10 stores one immutable observation per eligible half-hour, even without a purchase.
CREATE TABLE IF NOT EXISTS xau_forecast_v10(
 slot INTEGER PRIMARY KEY CHECK(slot%1800=0),
 issued INTEGER NOT NULL CHECK(issued BETWEEN slot AND slot+90),
 points INTEGER NOT NULL CHECK(points BETWEEN 0 AND 49),
 v9 INTEGER NOT NULL CHECK(v9 IN (0,1)),
 payload TEXT CHECK(payload IS NULL OR json_valid(payload)),
 CHECK((payload IS NULL AND v9=0) OR (points=49 AND payload IS NOT NULL))
);

-- V11 daily coefficient snapshots and matched, immutable research forecasts only.
CREATE TABLE IF NOT EXISTS xau_model_v11(
 day INTEGER PRIMARY KEY CHECK(day%86400=0),
 trained INTEGER NOT NULL CHECK(trained>=day AND trained<day+86400),
 n INTEGER NOT NULL CHECK(n>=0 AND n<=480),
 last INTEGER CHECK(last IS NULL OR last+2190<day),
 body TEXT NOT NULL CHECK(json_valid(body)),
 CHECK((n=0 AND last IS NULL) OR (n>0 AND last IS NOT NULL))
);
CREATE TABLE IF NOT EXISTS xau_forecast_v11(
 slot INTEGER PRIMARY KEY CHECK(slot%1800=0),
 issued INTEGER NOT NULL CHECK(issued BETWEEN slot AND slot+90),
 base_issued INTEGER NOT NULL CHECK(base_issued BETWEEN slot AND issued),
 day INTEGER NOT NULL CHECK(day%86400=0 AND slot>=day AND slot<day+86400),
 mode TEXT NOT NULL CHECK(mode IN ('bull','bear','range')),
 payload TEXT NOT NULL CHECK(json_valid(payload)),
 FOREIGN KEY(day) REFERENCES xau_model_v11(day)
);
