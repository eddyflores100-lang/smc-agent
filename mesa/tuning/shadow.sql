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
