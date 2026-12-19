"""Synthetic checks only. Market scores come exclusively from paired.py."""
import numpy as np
import pandas as pd
from rotation import recenter, combine, forecast, features, audit, H

def test_chronology():
    rng = np.random.default_rng(71)
    t = pd.date_range("2022-12-01", periods=950, freq="h").append(
        pd.date_range("2023-11-01",periods=1800,freq="h"))
    v = pd.DataFrame(rng.normal(size=(len(t),5)),index=t)
    d = pd.DataFrame(rng.normal(size=(len(t),3)),index=t,columns=["move","long","short"])
    ref = pd.DataFrame(rng.uniform(.4,.6,(len(t),3)),index=t,columns=["prior","neural","adaptive"])
    cut = pd.Timestamp("2024-01-01")
    before, info = forecast(v,d,ref)
    late = d.copy()
    late.loc[t+H>=cut]*=-1
    after, other = forecast(v,late,ref)
    assert info["threshold"]==other["threshold"]
    pd.testing.assert_frame_equal(before.loc[:cut],after.loc[:cut])
    p,w = combine(ref,d.move)
    q,k = combine(ref,late.move)
    np.testing.assert_allclose(w.sum(axis=1),1)
    np.testing.assert_array_equal(w[t<=cut],k[t<=cut])
    assert not np.allclose(w[-1],k[-1])
    y = d.join(before,how="inner").join(ref)
    y["hybrid"] = y.prior
    y["chosen"] = False
    y.loc[y.index[0],"move"]=0
    r = audit(y)
    assert r["all"]["rotation"]["n"]==len(y)-1
    assert r["selected"]["rotation"]["meanBP"] is None
    assert r["cost"]["rotation"]["n"]==r["cost"]["hybrid"]["n"]
    assert not r["passes"]
    names = ["spread","vol60","jump","downSweep","upSweep","london","hour","weekday","vol180"]
    names += [f"{k}{j}" for k in ("move","range","pos","pressure") for j in (5,15,60,180)]
    x = pd.DataFrame(rng.uniform(.1,2,(len(t),len(names))),index=t,columns=names)
    a = features(x,ref,x.hour>1)
    x.loc[t>cut,"move60"]*=100
    b = features(x,ref,x.hour>1)
    pd.testing.assert_frame_equal(a.loc[:cut],b.loc[:cut])
    long_t = pd.date_range("2026-07-01", periods=3500, freq="h")
    price = pd.Series(.54,index=long_t)
    ret = pd.Series(-1.,index=long_t)
    side = pd.DataFrame(dict(long=.44,short=.45),index=long_t)
    shifted, mask = recenter(price,ret,side)
    assert shifted.iloc[1]==.54 and shifted.iloc[-1]>=.505 and shifted.iloc[-1]<.54
    ret.loc["2026-10-01":]=1.
    newer, mask2 = recenter(price,ret,side)
    pd.testing.assert_series_equal(shifted,newer)
    pd.testing.assert_series_equal(mask,mask2)
    print("Rotation: target delay, future prices, fixed filter, denominators and zero coverage passed")


if __name__ == "__main__":
    test_chronology()
