"""Market context: do not publish headline text, model weights from HF, or any credentials."""
import datetime as dt, time, json, re, os, requests, traceback
from pathlib import Path
from email.utils import parsedate_to_datetime
from defusedxml import ElementTree as ET
from concurrent.futures import ThreadPoolExecutor
from urllib.parse import quote
from collections import Counter

now=int(time.time())
terms={'BTCUSD':'Bitcoin','EURUSD':'Euro ECB','GBPUSD':'Pound Bank of England','XAUUSD':'Gold futures','NAS100':'Nasdaq 100'}
patterns={'BTCUSD':r'\b(bitcoin|btc|crypto)\b','EURUSD':r'\b(ecb|eur|euro|eurozone)\b','GBPUSD':r'\b(gbp|boe|bank of england|sterling|british pound)\b','XAUUSD':r'\b(gold|bullion)\b','NAS100':r'\b(nasdaq|tech stocks|nvidia|apple stock)\b'}
politics=r'\b(war|strike|sanctions|ceasefire|tariffs?|conflict|election|invasion|embargo|blockade|missile|geopolitical)\b'
def get(url,params=None):
    r=requests.get(url,params=params,timeout=14,headers={'User-Agent':'AliceLabsSMC/1.0 research'})
    r.raise_for_status()
    return r
def attempt(tag,fn,default=None):
    try:return fn()
    except Exception as e:
        print(tag,type(e).__name__,str(e)[:160] if 'Finnhub' not in tag else '')
        return default

def supplemental(source,url):
    root=ET.fromstring(get(url).content)
    out=[]
    for node in root.findall('.//item'):
        try:t=parsedate_to_datetime(node.findtext('pubDate')).timestamp()
        except Exception:continue
        if 0<=now-t<86400:out.append((node.findtext('title','')[:280],int(t),source))
    return out
def yahoo(sym):
    a=get('https://query1.finance.yahoo.com/v1/finance/search',{'q':sym,'newsCount':30,'quotesCount':1}).json()
    return [(i['title'][:280],i['providerPublishTime'],'Yahoo') for i in a.get('news',[]) if 0<=now-i.get('providerPublishTime',0)<86400]
def gdelt():
    a=requests.get('https://api.gdeltproject.org/api/v2/doc/doc',timeout=28,params={'query':'(bitcoin OR Nasdaq OR "gold prices" OR "Bank of England" OR ECB) sourcelang:english','format':'json','mode':'artlist','maxrecords':220,'timespan':'24h','sort':'datedesc'}).json()['articles']
    out=[]
    for x in a:
        t=int(dt.datetime.strptime(x['seendate'],'%Y%m%dT%H%M%SZ').replace(tzinfo=dt.timezone.utc).timestamp())
        if 0<=now-t<86400:out.append((x['title'][:280],t,'GDELT'))
    return out
def trends():
    x=ET.fromstring(get('https://trends.google.com/trending/rss?geo=US').content)
    return [e.findtext('title','') for e in x.findall('.//item') if 0<=now-parsedate_to_datetime(e.findtext('pubDate')).timestamp()<86400]
def fred(series='T10Y2Y'):
    raw=requests.get('https://fred.stlouisfed.org/graph/fredgraph.csv?id='+series+'&cosd='+dt.date.fromtimestamp(now-21*86400).isoformat(),timeout=25)
    raw.raise_for_status()
    raw=raw.text
    for line in reversed(raw.strip().splitlines()):
        date,spread=line.split(',')
        if spread and spread!='.':return {'day':date,'value':float(spread)}
def macro_series(series):
    # Keep dates. The serving layer rejects stale observations.
    start=dt.date.fromtimestamp(now-50*86400).isoformat()
    txt=get("https://fred.stlouisfed.org/graph/fredgraph.csv",{"id":series,"cosd":start}).text
    rows=[(d,float(x)) for d,x in (line.split(",") for line in txt.strip().splitlines()[1:])
          if x not in ("",".") and d<=dt.date.fromtimestamp(now).isoformat()]
    if len(rows)<2:return None
    return {"day":rows[-1][0],"value":rows[-1][1],"change":round(rows[-1][1]-rows[-2][1],6)}

def cme():
    d=get('https://query1.finance.yahoo.com/v8/finance/chart/BTC%3DF',{'range':'5d','interval':'1h'}).json()['chart']['result'][0]['meta']
    if d.get('symbol')!='BTC=F':return None
    at=int(d['regularMarketTime'])
    return {'value':float(d['regularMarketPrice']),'day':dt.datetime.fromtimestamp(at,dt.timezone.utc).date().isoformat(),'at':at}

def cftc():
    # CFTC Legacy Futures Only. Report dates are not publication dates.
    ids={'BTCUSD':'133741','GBPUSD':'096742','EURUSD':'099741','XAUUSD':'088691','NAS100':'209742'}
    data=get('https://publicreporting.cftc.gov/resource/6dca-aqww.json',{'$where':"cftc_contract_market_code in ("+','.join("'"+i+"'" for i in ids.values())+")",'$order':'report_date_as_yyyy_mm_dd DESC','$limit':'40'}).json()
    if data:print('COT fields',[k for k in data[0] if 'noncomm' in k][:6])
    out={}
    for s,code in ids.items():
        items=[r for r in data if r.get('cftc_contract_market_code')==code]
        if items:
            a=items[0]
            n=int(a['open_interest_all'])
            if n>0:out[s]={'day':a['report_date_as_yyyy_mm_dd'][:10],'net':(int(a['noncomm_positions_long_all'])-int(a['noncomm_positions_short_all']))/n}
    return out

def sentiment(headlines):
    import torch
    from transformers import AutoTokenizer,AutoModelForSequenceClassification
    torch.set_num_threads(2)
    name='mrm8488/distilroberta-finetuned-financial-news-sentiment-analysis'
    cfg=get('https://huggingface.co/api/models/'+name).json()
    ref='ae0eab9ad336d7d548e0efe394b07c04bcaf6e91'
    if cfg.get('cardData',{}).get('license')!='apache-2.0':raise RuntimeError('verify model license')
    print('Sentiment',name,ref)
    tokenizer=AutoTokenizer.from_pretrained(name,revision=ref,trust_remote_code=False)
    model=AutoModelForSequenceClassification.from_pretrained(name,revision=ref,trust_remote_code=False,weights_only=True).eval()
    mapping={v.lower():int(k) for k,v in model.config.id2label.items()}
    print('labels',mapping)
    pos,neg=mapping['positive'],mapping['negative']
    results={}
    for s,news in headlines.items():
        if len(news)<3:continue
        with torch.inference_mode():
            enc=tokenizer([r[0] for r in news],padding=True,truncation=True,max_length=96,return_tensors='pt')
            p=model(**enc).logits.softmax(-1)
        results[s]=round(float((p[:,pos]-p[:,neg]).mean()),5)
    return results

if __name__=='__main__':
    additional={'CNBC':'https://www.cnbc.com/id/100003114/device/rss/rss.html','CNBC-world':'https://www.cnbc.com/id/100727362/device/rss/rss.html',
        'MarketWatch':'https://feeds.content.dowjones.io/public/rss/mw_topstories',
        'CoinDesk':'https://www.coindesk.com/arc/outboundfeeds/rss/',
        'ForexLive':'https://investinglive.com/feed/news/','Investing':'https://www.investing.com/rss/news_1.rss'}
    with ThreadPoolExecutor(max_workers=7) as pool:
        jobs={k:pool.submit(attempt,k,fn) for k,fn in [('FRED',fred),('VIX',lambda:fred('VIXCLS')),('CME',cme),('CFTC',cftc),('Trends',trends),('GDELT',gdelt)]}
        macro={k:pool.submit(attempt,k,lambda i=k:macro_series(i)) for k in ["DTWEXBGS","DFII10","DGS10","EFFR"]}
        extra=[pool.submit(attempt,label,lambda l=label,u=url:supplemental(l,u),[]) for label,url in additional.items()]
        news={s:pool.submit(attempt,s,lambda q=q:yahoo(q),[]) for s,q in {'BTCUSD':'BTC-USD','EURUSD':'EURUSD=X','GBPUSD':'GBPUSD=X','XAUUSD':'GC=F','NAS100':'^NDX'}.items()}
    trend=jobs['Trends'].result() or []
    articles=jobs['GDELT'].result() or []
    print('GDELT candidates',len(articles))
    for job in extra:articles.extend(job.result())
    feed={}
    for s,pattern in patterns.items():
        unique={}
        for item in articles+news[s].result():
            if re.search(pattern,item[0],re.I):unique.setdefault(re.sub(r'\W+','',item[0].lower())[:75],item)
        feed[s]=sorted(unique.values(),key=lambda v:-v[1])[:32]
    tone=attempt('DistilRoBERTa',lambda:sentiment(feed),{}) if any(feed.values()) else {}
    data={'created':now,'macro':{k:v.result() for k,v in macro.items() if v.result()},'vix':jobs['VIX'].result(),'cme':jobs['CME'].result(),'gdeltAvailable':jobs['GDELT'].result() is not None,'cot':jobs['CFTC'].result() or {},'fred':jobs['FRED'].result(),'markets':{}}
    for s,items in feed.items():
        data['markets'][s]={'sources':dict(Counter(v[2] for v in items)),'n':len(items),'sentiment':tone.get(s),
          'geopolitics':sum(bool(re.search(politics,x[0],re.I)) for x in items),
          'trends':sum(bool(re.search(patterns[s],x,re.I)) for x in trend) if trend else None}
    world={}
    for text,stamp,source in articles:
        if now-86400<=stamp<=now and re.search(politics,text,re.I):
            world.setdefault(re.sub(r"[^a-z0-9]","",text.lower())[:72],(stamp,source))
    data["world"]={"count":len(world),"sources":len({v[1] for v in world.values()}),
                   "latest":max([v[0] for v in world.values()],default=None)}
    print(json.dumps(data))
    Path('output/context.json').write_text(json.dumps(data,allow_nan=False))
