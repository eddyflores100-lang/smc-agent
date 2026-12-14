"""Check explicit metadata routes without inference, searches or token disclosure."""
import json
import os
from urllib.error import HTTPError
from urllib.parse import urlencode
from urllib.request import HTTPRedirectHandler, ProxyHandler, Request, build_opener

PROVIDERS={
 "GROQ_API_KEY":("https://api.groq.com/openai/v1/models","bearer",("data",)),
 "GEMINI_API_KEY":("https://generativelanguage.googleapis.com/v1beta/models?pageSize=1","x-goog-api-key",("models",)),
 "MISTRAL_API_KEY":("https://api.mistral.ai/v1/models","bearer",("data",)),
 "HF_TOKEN":("https://huggingface.co/api/whoami-v2","bearer",("name",)),
 "FIRECRAWL_API_KEY":("https://api.firecrawl.dev/v2/team/credit-usage","bearer",("success","data")),
 "TAVILY_API_KEY":("https://api.tavily.com/usage","bearer",("key","account")),
 "SERPAPI_API_KEY":("https://serpapi.com/account.json","query",("account_id",)),
 "OPENROUTER_API_KEY":("https://openrouter.ai/api/v1/key","bearer",("data",)),
}
PRESENCE=("ALPHA_VANTAGE_API_KEY","JINA_API_KEY","SERPER_API_KEY","KAGGLE_API_TOKEN","COINGECKO_API_KEY")
class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self,*a,**kw):return None

def req(req):
    with build_opener(ProxyHandler({}),NoRedirect()).open(req,timeout=8) as res:
        return json.loads(res.read(400_001))

def check(env,fetch=req):
    out={}
    for var,(url,style,fields) in PROVIDERS.items():
        key=env.get(var)
        if not key:
            out[var]="not_configured";continue
        headers={"Accept":"application/json"}
        if style=="query":url+="?"+urlencode({"api_key":key})
        if style=="bearer":headers["Authorization"]="Bearer "+key
        if style=="x-goog-api-key":headers[style]=key
        try:
            data=fetch(Request(url,headers=headers,method="GET"))
            out[var]="ok_metadata" if isinstance(data,dict) and not data.get("error") and data.get("success") is not False and all(k in data for k in fields) else "unexpected_response"
        except HTTPError as err:
            st=err.code
            out[var]="credential_or_scope_rejected" if st in (401,403) else "quota_or_rate_blocked" if st in (402,429) else "redirect_blocked" if 300<=st<400 else f"http_{st}"
        except Exception:out[var]="unavailable"
    for var in PRESENCE:out[var]="present_not_network_verified" if env.get(var) else "not_configured"
    return out
if __name__=="__main__":
    print(json.dumps(check(os.environ),sort_keys=True))
