import gzip
import numpy as np
import pandas as pd
from weekly import minutes, match


def test_archive():
    body = b"timestamp,ask,bid,ask_volume,bid_volume\n"+b"2026-09-12 13:00:10.025,10,9,1,1\n"*200000
    body += b"2026-09-12 13:00:10.025,12,11,1,1\n2026-09-12 13:02:12.123,13,12,1,1\n"
    data = gzip.compress(body)
    bars = minutes(data,200002)
    assert len(bars)==2 and bars.iloc[0].bid==11 and bars.iloc[-1].ask==13
    assert bars.index[-1]-bars.index[0]==pd.Timedelta(minutes=2)
    with np.testing.assert_raises(ValueError):
        minutes(data,200003)
    idx = pd.date_range("2026-09-10",periods=6000,freq="min",tz="UTC")
    control = pd.DataFrame(dict(bid=np.arange(len(idx))+100,ask=np.arange(len(idx))+101),index=idx)
    assert match(control,control)["matched"]==6000
    with np.testing.assert_raises(ValueError):
        match(control,control.shift(1))
    other = control.copy()
    other.iloc[:31,1]+=1
    with np.testing.assert_raises(ValueError):
        match(control,other)
    print("Tick boundaries, no filling, both price sides and source mismatch verified")


if __name__ == "__main__":
    test_archive()
