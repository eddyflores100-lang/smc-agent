"""Public FX reference and optional tokenized-gold context, not spot quotes."""
import datetime as dt
import math
import os
from urllib.request import Request
from search_news import fetch

FX = "https://api.frankfurter.dev/v2/rate/eur/usd"
COIN = ("https://api.coingecko.com/api/v3/simple/price"
        "?ids=pax-gold,tether-gold&vs_currencies=usd&include_last_updated_at=true")

def eur_usd(asof, get=fetch):
    try:
        x = get(Request(FX))
        day = dt.date.fromisoformat(x["date"])
        rate = float(x["rate"])
        if (x["base"], x["quote"]) != ("EUR", "USD") or day > asof.date() or not (math.isfinite(rate) and rate>0):
            raise ValueError
        return {"state":"ok","source":FX,"data":{"series":"EUR/USD", "date":day.isoformat(),
                "value":rate,"not_spot_gold":True,"vintage":"public daily reference; not intraday or historical as-of replay"}}
    except Exception as exc:
        return {"state":"unavailable","source":FX,"error":type(exc).__name__}

def tokenized_gold(asof, get=fetch, env=None):
    key = (os.environ if env is None else env).get("COINGECKO_API_KEY")
    if not key:
        return {"state":"not_configured","source":COIN}
    try:
        data = get(Request(COIN,headers={"x-cg-demo-api-key": key}))
        rows=[]
        for coin in ("pax-gold","tether-gold"):
            x=data[coin]
            t=dt.datetime.fromtimestamp(x["last_updated_at"],dt.timezone.utc)
            value=float(x["usd"])
            if t>asof or not (math.isfinite(value) and value>0):
                raise ValueError
            rows.append({"series":coin,"value":value,"observed_at":t.isoformat(),
                         "not_spot_gold":True})
        return {"state":"ok","source":COIN,"data":rows}
    except Exception as exc:
        return {"state":"unavailable","source":COIN,"error":type(exc).__name__}
