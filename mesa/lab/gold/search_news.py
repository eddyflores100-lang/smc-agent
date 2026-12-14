"""Optional read-only search for the gold radar. One bounded query per provider."""
import datetime as dt
import json
import os
from urllib.parse import urlencode, urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener

TAVILY = "https://api.tavily.com/search"
SERPAPI = "https://serpapi.com/search.json"
QUERY = 'gold price XAU/USD dollar real yields Federal Reserve'
PROVIDERS = {"tavily": ("TAVILY_API_KEY", TAVILY), "serpapi": ("SERPAPI_API_KEY", SERPAPI)}

class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None

def fetch(request):
    with build_opener(NoRedirect()).open(request, timeout=10) as res:
        b = res.read(500001)
    if len(b)>500000:
        raise ValueError("Response too large")
    return json.loads(b)

def dated(val):
    if not isinstance(val,str):
        return None
    try:
        x = dt.datetime.fromisoformat(val.replace("Z","+00:00"))
        return x.astimezone(dt.timezone.utc) if x.tzinfo is not None else None
    except ValueError:
        return None

def documents(obj, kind, now):
    raw = obj["results" if kind=="tavily" else "news_results"]
    if kind=="serpapi":
        raw = [leaf for x in raw for leaf in (x.get("stories") or [x]) if isinstance(leaf,dict)]
    results,seen = [],set()
    for row in raw[:30]:
        u,title = row.get("url" if kind=="tavily" else "link",""), row.get("title","")
        p = urlsplit(u)
        if p.scheme not in {"https","http"} or not p.hostname or p.username or p.password or not title.strip():
            continue
        url = p._replace(query="",fragment="").geturl()
        if url in seen:continue
        ts = dated(row.get("published_date" if kind=="tavily" else "iso_date"))
        if ts and ts>now:continue
        seen.add(url)
        item={"title":title.strip()[:300],"url":url,"observed_at":now.isoformat()}
        if ts:item["published_at"]=ts.isoformat()
        results.append(item)
    return results[:8]

def collect(kind, now, env=None, get=fetch):
    env = os.environ if env is None else env
    secret, endpoint = PROVIDERS[kind]
    token = env.get(secret)
    if not token:
        return {"state":"not_configured","source":endpoint}
    try:
        if kind=="tavily":
            req=Request(endpoint,data=json.dumps(dict(query=QUERY,topic="news",search_depth="basic",
                        time_range="week",max_results=8,include_answer=False)).encode(),method="POST",
                        headers={"Authorization":"Bearer "+token,"Content-Type":"application/json"})
        else:
            req=Request(endpoint+"?"+urlencode(dict(engine="google_news",q=QUERY+" when:7d",hl="en",
                        gl="us",api_key=token)))
        rows=documents(get(req),kind,now)
        return {"state":"ok" if rows else "empty","data":rows,"source":endpoint}
    except Exception as exc:
        # Never return provider message or authenticated URL.
        return {"state":"unavailable","source":endpoint,"error":type(exc).__name__}
