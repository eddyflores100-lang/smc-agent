"""Additional 2026-11/12 cohort. Validate both price sides against the pinned mirror first."""
import lzma
import time
import numpy as np
import pandas as pd
import requests
from gold import minute_side, quote_features


def read_day(day, side):
    # Dukascopy's archive indexes January as 00. Big-endian seconds, OHLC and volume.
    file = f"{day.year}/{day.month-1:02d}/{day.day:02d}/{side.upper()}_candles_min_1.bi5"
    url = "https://datafeed.dukascopy.com/datafeed/XAUUSD/"+file
    r = requests.get(url, timeout=12)
    # One bounded retry on the overlap probe only. Never fan out after a rejected probe.
    if r.status_code == 429 and day==pd.Timestamp("2026-09-15",tz="UTC"):
        retry = r.headers.get("Retry-After", "30")
        if retry.isdigit() and int(retry)<=60:
            time.sleep(max(20,int(retry)))
            r = requests.get(url,timeout=12)
    r.raise_for_status()
    if not 0 < len(r.content) < 100000:
        raise ValueError("no minute data")
    payload = lzma.LZMADecompressor(memlimit=64*1024*1024).decompress(r.content, max_length=1441*24)
    rec = np.frombuffer(payload, dtype=">u4,>u4,>u4,>u4,>u4,>f4")
    sec = rec["f0"].astype(int)
    if len(sec)<500 or len(sec)>1440 or (np.diff(sec)<=0).any() or (sec%60).any() or sec.max()>=86400:
        raise ValueError("bad time grid")
    p = rec["f2"].astype(float)/1000
    return pd.Series(p,index=day+pd.to_timedelta(sec,unit="s"),name=side)


def sessions():
    try:
        control = pd.Timestamp("2026-09-15",tz="UTC")
        for side in ("bid","ask"):
            direct = read_day(control,side)
            prior = minute_side(2026,9,side)
            old = prior.reindex(direct.index)
            if len(direct)<1200 or np.isclose(direct,old,rtol=0,atol=.0001).mean()<.995:
                return [],"feed_mismatch"
    except (OSError,ValueError,lzma.LZMAError,EOFError,requests.RequestException) as exc:
        print("Independent source unavailable",type(exc).__name__,getattr(getattr(exc,"response",None),"status_code",None))
        return [],"source_unverified"
    def pair(day):
        try:
            df = pd.concat([read_day(day,s) for s in ["bid","ask"]],axis=1,join="inner").dropna()
            return df if len(df)>500 else None
        except (OSError,ValueError,lzma.LZMAError,EOFError,requests.RequestException):
            return None
    dates = pd.bdate_range("2026-11-02","2026-12-17",tz="UTC")
    complete = []
    for day in dates:
        time.sleep(.8)
        v = pair(day)
        if v is None:
            print("Incomplete daily archive",len(complete),len(dates))
            return [],"incomplete_archive"
        complete.append(v)
    quotes = pd.concat(complete)
    return [quote_features(g) for _,g in quotes.groupby(quotes.index.month)],"verified"
