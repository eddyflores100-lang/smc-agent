"""Produce a sanitized public snapshot from four fixed official feeds."""
import datetime as d
import json
from concurrent.futures import ThreadPoolExecutor
from market_context import eur_usd
from gold_radar import fetch,parse_bls_news
from edgar_gold import collect

def snapshot(now=None):
    now=now or d.datetime.now(d.timezone.utc)
    def fx():
        r=eur_usd(now)
        rows=[{'title':'Referencia oficial diaria EUR/USD: '+str(r['data']['value']),
               'date':r['data']['date'],'url':r['source']}] if r['state']=='ok' else []
        return {'id':'Frankfurter · EUR/USD','url':r['source'],'status':r['state'],'rows':rows}
    def bls():
        u='https://www.bls.gov/feed/bls_latest.rss'
        try:
            rows=[{'title':x['title'][:240],'date':x['published_at'],'url':x['url']}
                   for x in parse_bls_news(fetch(u),now)[:4]]
        except Exception:rows=[]
        return dict(id='BLS · publicaciones',url=u,status='ok' if rows else 'unavailable',rows=rows)
    def sec():
        return [dict(id='SEC EDGAR · '+k[10:].upper(),url=v['source'],status=v['state'],
                     rows=[{'title':i['title'],'date':i['published_at'],'url':i['url']}
                           for i in v.get('data',[])[:4]]) for k,v in collect(now).items()]
    with ThreadPoolExecutor(max_workers=3) as e:
        a,b,c=(e.submit(x) for x in (fx,bls,sec))
        return {'checked_at':now.isoformat(),'sources':[a.result(),b.result()]+c.result()}

if __name__=='__main__':
    print(json.dumps(snapshot(),ensure_ascii=False,allow_nan=False))
