"""Reconstruct both minute closes from a pinned, independent Dukascopy tick archive."""
import hashlib
import io
import numpy as np
import pandas as pd

REV = "6bef3b5f8f0860eaa41bc5f8a2b88a3ad2b1182c"
BASE = f"https://raw.githubusercontent.com/Touhid-HZ/xauusd-tick-data-2026/{REV}/data/tick/"
# Manifest from the pinned repository: tick count, compressed bytes and Git blob id.
WEEKS = {
    37: (2189301, 16559905, "adfb79dab1108b07d6945b94a082944af43f35b6"),
    44: (2319930, 17731121, "75b6f61b9f33defe323ecb05eb67c2e088cec6c4"),
    45: (2674446, 21765569, "65856777c2c202274dd72f28ce32cda6cbef8da5"),
    46: (2946657, 24694219, "5fdc071397d0161804bef7221b9a0d077cbfda58"),
    47: (3784519, 31277077, "e22624e3f4c1ae64a4c4f2c253bd644564a61305"),
    48: (2612426, 21652878, "e6b239066d23c011956a7685726186a049f07c7f"),
    49: (1198213, 9998731, "bf6e16b40fa736ad0ed403fb6ce1fc97400e08d6"),
}


def minutes(data, count):
    parts = []
    total = 0
    previous = None
    # Consecutive ticks may share a timestamp. Preserve the provider's row order.
    reader = pd.read_csv(io.BytesIO(data),compression="gzip",usecols=["timestamp","bid","ask"],
                         chunksize=200000)
    for block in reader:
        total += len(block)
        stamp = pd.to_datetime(block.timestamp, format="%Y-%m-%d %H:%M:%S.%f", utc=True)
        values = block[["bid","ask"]].to_numpy()
        if (total>count or stamp.isna().any() or not stamp.is_monotonic_increasing or
            (previous is not None and stamp.iloc[0]<previous) or not np.isfinite(values).all()
            or (values<=0).any()):
            raise ValueError("Invalid tick series")
        previous = stamp.iloc[-1]
        block.index = stamp.dt.floor("min")
        parts.append(block.loc[~block.index.duplicated(keep="last"),["bid","ask"]])
    if total != count:
        raise ValueError("Incomplete tick archive")
    df = pd.concat(parts)
    df = df[~df.index.duplicated(keep="last")]
    if (df.ask < df.bid).any():
        raise ValueError("Crossed minute close")
    return df


def week(w):
    import requests
    count, size, oid = WEEKS[w]
    r = requests.get(BASE+f"XAUUSD_2026_w{w:02d}.csv.gz",timeout=45)
    r.raise_for_status()
    data = r.content
    if len(data)!=size or hashlib.sha1(f"blob {size}\0".encode()+data).hexdigest()!=oid:
        raise ValueError("Tick file differs from pinned blob")
    quotes = minutes(data,count)
    start = pd.Timestamp("2026-01-01",tz="UTC")+pd.Timedelta(days=(w-1)*7)
    if not (start<=quotes.index.min()<=quotes.index.max()<start+pd.Timedelta(days=7)):
        raise ValueError("Wrong weekly date range")
    print("Weekly observations",w,count,len(quotes),flush=True)
    return quotes


def match(control, original):
    if not control.index.is_unique or not control.index.is_monotonic_increasing:
        raise ValueError("Invalid control dates")
    aligned = original.reindex(control.index)
    hits = np.isclose(control[["bid","ask"]],aligned[["bid","ask"]],rtol=0,atol=.0001)
    success = hits.all(axis=1)
    print("Minute agreement", len(control), hits.mean(axis=0), success.mean(),flush=True)
    if len(control)<5500 or success.mean()<.995:
        raise ValueError("Minute feeds disagree")
    return dict(checked=len(control),matched=int(success.sum()),bid=int(hits[:,0].sum()),ask=int(hits[:,1].sum()))


def archived(minute_side, quote_features):
    control = week(37)
    previous = pd.concat([minute_side(2026,9,s) for s in ["bid","ask"]],axis=1)
    check = match(control,previous)
    quotes = pd.concat([week(w) for w in range(44,50)]).loc["2026-11-01":"2026-12-04"]
    if not quotes.index.is_unique or not quotes.index.is_monotonic_increasing:
        raise ValueError("Overlapping weeks")
    expected = pd.bdate_range("2026-11-02","2026-12-04",tz="UTC")
    counts = quotes.groupby(quotes.index.normalize()).size().reindex(expected,fill_value=0)
    if counts.min()<500 or quotes.index[-1]<pd.Timestamp("2026-12-04 21:55",tz="UTC"):
        raise ValueError("Missing trading days")
    blocks = [quote_features(g) for _,g in quotes.groupby(quotes.index.month)]
    if len(blocks)!=2 or any(len(b[0])<35 for b in blocks):
        raise ValueError("Insufficient continuous sessions")
    info = dict(source="weekly_ticks",revision=REV,control=check,weekdays=len(expected),
                minutes=len(quotes),last=str(quotes.index[-1]))
    return blocks, info
