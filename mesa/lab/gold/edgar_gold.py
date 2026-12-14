"""Read-only public SEC EDGAR gold fund filings; not market quotes."""
import datetime as dt
import re
import time
from urllib.parse import quote
from urllib.request import Request
from search_news import NoRedirect
from urllib.request import build_opener
import json

FUNDS = {"GLD": "0001222333", "IAU": "0001278680"}
FORMS = {"8-K","8-K/A","10-K","10-K/A","10-Q","10-Q/A","S-1","S-1/A","S-3","S-3/A","424B2","424B3","424B5","497","DEF 14A"}
USER_AGENT = "AliceLabs LLC SMC research contacto@alicelabs.site"

def fetch(req):
    with build_opener(NoRedirect()).open(req,timeout=8) as res:
        b=res.read(4_000_001)
    if len(b)>4_000_000:raise ValueError("SEC response too large")
    return json.loads(b)

def parse(obj, ticker, cik, asof):
    if int(obj["cik"])!=int(cik) or ticker not in obj.get("tickers",[]):
        raise ValueError("Unexpected EDGAR filer")
    recent=obj["filings"]["recent"]
    out=[]
    keys=("form","acceptanceDateTime","accessionNumber","primaryDocument")
    for form,accepted,accession,document in zip(*(recent[k] for k in keys),strict=True):
        if form not in FORMS or not re.fullmatch(r"\d{10}-\d{2}-\d{6}",accession) or not re.fullmatch(r"[a-zA-Z0-9_.-]{1,150}",document):
            continue
        try:date=dt.datetime.fromisoformat(accepted.replace("Z","+00:00"))
        except (AttributeError,ValueError):continue
        if date.tzinfo is None or date>asof:continue
        out.append({"series":ticker,"title":f"{ticker} · SEC {form}","form":form,
                    "published_at":date.astimezone(dt.timezone.utc).isoformat(),
                    "url":f"https://www.sec.gov/Archives/edgar/data/{int(cik)}/{accession.replace('-','')}/{quote(document)}",
                    "not_spot_gold":True})
    return sorted(out,key=lambda x:x["published_at"],reverse=True)[:8]

def collect(asof,get=fetch,wait=time.sleep):
    out={}
    for i,(ticker,cik) in enumerate(FUNDS.items()):
        if i:wait(0.3)
        source=f"https://data.sec.gov/submissions/CIK{cik}.json"
        try:
            obj=get(Request(source,headers={"User-Agent":USER_AGENT,"Accept":"application/json"}))
            rows=parse(obj,ticker,cik,asof)
            item={"state":"ok" if rows else "empty","data":rows,"source":source}
        except Exception as exc:
            item={"state":"unavailable","source":source,"error":type(exc).__name__}
        out["sec_edgar_"+ticker.lower()]=item
    return out
