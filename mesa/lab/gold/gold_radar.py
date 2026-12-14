"""SMC Gold public-source radar. Reports context only; never emits orders or forecasts."""
import argparse, concurrent.futures, datetime as dt, html,json, re, os, email.utils
import xml.etree.ElementTree as ET
from pathlib import Path
from urllib.parse import urlencode,urlparse
from urllib.request import Request,urlopen
from zoneinfo import ZoneInfo
UTC=dt.timezone.utc
NY=ZoneInfo('America/New_York')
FRED='https://fred.stlouisfed.org'
BLS='https://api.bls.gov/publicAPI/v1/timeseries/data/'
CFTC='https://publicreporting.cftc.gov/resource/rxbv-e226.json'
GDELT='https://api.gdeltproject.org/api/v2/doc/doc'
FED_CAL='https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm'
BLS_CAL='https://www.bls.gov/schedule/news_release/bls.ics'

def text_html(s):
    return html.unescape(re.sub(r'<[^>]*>','',s)).strip()

def market_url(base,params):
    return base+'?'+urlencode(params)

def fetch(url):
    with urlopen(Request(url,headers={'User-Agent':'AliceLabs-SMC-research/1.0'}),timeout=10) as r:
        raw=r.read(2_500_001)
        if len(raw)>2_500_000:raise ValueError('Payload exceeds limit')
        return raw.decode('utf-8-sig')

def parse_fred(raw,asof):
    matches=re.findall(r'<td[^>]*>\s*(20\d{2}-\d{2}-\d{2})\s*:?\s*(?:&nbsp;)?\s*</td>\s*<td[^>]*>\s*(-?\d+(?:\.\d+)?)\s*</td>',raw,re.I)
    matches+=re.findall(r'^\s*#?(20\d{2}-\d{2}-\d{2})\|\s*(-?\d+(?:\.\d+)?)\s*$',raw,re.M)
    rows=sorted({d:float(v) for d,v in matches if d<=asof.date().isoformat()}.items(),reverse=True)[:5]
    if not rows:raise ValueError('FRED table did not supply dated numeric rows')
    return {'vintage':'current display only; not point-in-time','observations':[{'date':d,'value':v} for d,v in rows]}

def parse_bls(raw,asof):
    obj=json.loads(raw)
    if obj['status']!='REQUEST_SUCCEEDED':raise ValueError('BLS returned no successful series')
    series=obj['Results']['series'][0]
    data=[{'period':f"{x['year']}-{x['period'][1:]}",'value':float(x['value'].replace(',',''))}
          for x in series['data'] if re.fullmatch(r'M(?:0[1-9]|1[0-2])',x['period']) and x['value']!='-'
          and f"{x['year']}-{x['period'][1:]}"<=asof.strftime('%Y-%m')]
    if not data:raise ValueError('Empty BLS series')
    return {'series':series['seriesID'],'vintage':'current display only','observations':sorted(data,key=lambda x:x['period'],reverse=True)[:5]}

def parse_ics(raw,asof):
    s=re.sub(r'\r?\n[ \t]','',raw)
    out=[]
    for item in re.findall(r'BEGIN:VEVENT\s*(.*?)\s*END:VEVENT',s,re.S):
        name=re.search(r'^SUMMARY[^:]*:(.*)$',item,re.M)
        stamp=re.search(r'^DTSTART(;[^:]*)?:(\d{8}T\d{6}Z?)',item,re.M)
        if not name or not stamp:continue
        name=name[1].strip()
        if not re.fullmatch(r'Consumer Price Index|Employment Situation|Producer Price Index',name,re.I):continue
        rawt=stamp[2]; spec=stamp[1] or ''
        if not rawt.endswith('Z') and not re.search(r'TZID=(US-Eastern|America/New_York)',spec,re.I):continue
        ts=dt.datetime.strptime(rawt.rstrip('Z'),'%Y%m%dT%H%M%S').replace(tzinfo=UTC if rawt.endswith('Z') else NY).astimezone(UTC)
        if asof<=ts<=asof+dt.timedelta(days=60):
            out.append({'title':name,'event_utc':ts.isoformat(),'published_calendar_observed_at':asof.isoformat()})
    return sorted(out,key=lambda x:x['event_utc'])[:10]

def parse_fed(raw,asof):
    out=[]
    parts=re.split(r'<h4[^>]*>\s*<a[^>]*>\s*(20\d{2}) FOMC Meetings\s*</a>\s*</h4>',raw,flags=re.I)
    for y,chunk in zip(parts[1::2],parts[2::2]):
        for month,d in re.findall(r'fomc-meeting__month[^>]*>(.*?)</div>.*?fomc-meeting__date[^>]*>(.*?)</div>',chunk,re.S):
            m=text_html(month).split('/'); nums=re.findall(r'\b\d{1,2}\b',text_html(d))
            try:
                when=dt.datetime.strptime(f"{y} {m[-1].strip()} {nums[-1]}",'%Y %B %d').date()
            except (ValueError,IndexError):continue
            if asof.astimezone(NY).date()<=when<=asof.date()+dt.timedelta(days=120):
                out.append({'title':'FOMC reunión','meeting_end_date_eastern':when.isoformat(),'exact_time_not_in_calendar':True})
    if len(parts)==1:raise ValueError('FOMC calendar format changed')
    return sorted({x['meeting_end_date_eastern']:x for x in out}.values(),key=lambda x:x['meeting_end_date_eastern'])[:6]

def parse_cftc(raw,asof):
    rows=[]
    for x in json.loads(raw):
        date=x['report_date_as_yyyy_mm_dd'][:10]
        if x['cftc_contract_market_code']!='088691' or date>asof.date().isoformat():continue
        if 'gold' not in x['market_and_exchange_names'].lower() or x['futonly_or_combined']!='FutOnly':continue
        long=int(x['m_money_positions_long_all']);short=int(x['m_money_positions_short_all'])
        rows.append({'period_date':date,'series':x['market_and_exchange_names'],'managed_money_net_contracts':long-short,'not_spot_gold':True,'period_date_not_release_time':True})
    if not rows:raise ValueError('No matching futures-only gold reports')
    return sorted(rows,key=lambda x:x['period_date'],reverse=True)[:5]

def parse_news(raw,asof):
    seen=set(); out=[]
    for x in json.loads(raw)['articles']:
        u=x.get('url',''); title=x.get('title','').strip()
        if urlparse(u).scheme not in {'https','http'} or not urlparse(u).hostname or not title:continue
        try: t=dt.datetime.strptime(x['seendate'],'%Y%m%dT%H%M%SZ').replace(tzinfo=UTC)
        except (KeyError,ValueError):continue
        if t>asof or (urlparse(u).hostname,title.casefold()) in seen:continue
        seen.add((urlparse(u).hostname,title.casefold()))
        out.append({'title':title[:300],'url':u,'observed_by_gdelt_at':t.isoformat(),'not_original_publication_time':True})
    return sorted(out,key=lambda x:x['observed_by_gdelt_at'],reverse=True)[:20]

def parse_bls_news(raw,asof):
    out=[]
    for item in ET.fromstring(raw).findall('./channel/item'):
        title=item.findtext('title','').strip()
        link=item.findtext('link','').strip()
        u=urlparse(link)
        if u.scheme!='https' or u.hostname not in {'www.bls.gov','bls.gov'} or not title:
            continue
        try:
            t=email.utils.parsedate_to_datetime(item.findtext('pubDate','')).astimezone(UTC)
        except (ValueError,TypeError):
            continue
        if t<=asof:out.append({'title':title,'url':link,'published_at':t.isoformat()})
    if not out:raise ValueError('No dated official headlines')
    return sorted(out,key=lambda v:v['published_at'],reverse=True)[:8]

def alfred(series,day,key,get=fetch):
    endpoint='https://api.stlouisfed.org/fred/series/observations'
    url=market_url(endpoint,{'series_id':series,'api_key':key,'file_type':'json',
      'realtime_start':day,'realtime_end':day,'observation_end':day,'sort_order':'desc','limit':12})
    raw=json.loads(get(url))
    rows=[{'date':x['date'],'value':float(x['value'])} for x in raw['observations']
          if x['value']!='.' and x['date']<=day][:5]
    if not rows:raise ValueError('No ALFRED rows for this vintage')
    return {'vintage_date':day,'observations':rows}

SOURCES={
 'fred_real_yield':(FRED+'/data/DFII10.txt',parse_fred),
 'fred_dollar':(FRED+'/data/DTWEXBGS.txt',parse_fred),
 'bls_cpi':(BLS+'CUUR0000SA0',parse_bls),
 'bls_payroll':(BLS+'CES0000000001',parse_bls),
 'bls_releases':(BLS_CAL,parse_ics),
 'bls_headlines':('https://www.bls.gov/feed/bls_latest.rss',parse_bls_news),
 'fed_meetings':(FED_CAL,parse_fed),
 'cftc_gold_positioning':(market_url(CFTC,{'$where':"cftc_contract_market_code='088691' AND futonly_or_combined='FutOnly'",'$order':'report_date_as_yyyy_mm_dd DESC','$limit':8}),parse_cftc),
 'gdelt_gold_news':(market_url(GDELT,{'query':'("gold price" OR "spot gold" OR XAUUSD) sourcelang:english','mode':'artlist','maxrecords':20,'timespan':'3d','format':'json'}),parse_news)
}

def run(asof=None,get=fetch,fred_cache=None,alfred_key=None,search=False,market_context=False,edgar=False):
    asof=asof or dt.datetime.now(UTC)
    def one(row):
        key,(url,parse)=row
        try: return key,{'state':'ok','source':url,'data':parse(get(url),asof)}
        except Exception as err: return key,{'state':'unavailable','source':url,'error':type(err).__name__,'detail':str(err)[:160]}
    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as x:
        sources=dict(x.map(one,SOURCES.items()))
    for name,series in [('fred_real_yield','DFII10'),('fred_dollar','DTWEXBGS')]:
        if fred_cache and sources[name]['state']=='unavailable':
            try:
                p=Path(fred_cache,series+'.txt')
                sources[name].update(state='cached',data=parse_fred(p.read_text(),asof),
                     cache_file_modified_at=dt.datetime.fromtimestamp(p.stat().st_mtime,UTC).isoformat())
            except (OSError,ValueError):pass
        if alfred_key:
            day=(asof.astimezone(NY).date()-dt.timedelta(days=1)).isoformat()
            try:
                sources['alfred_'+series]={'state':'ok','data':alfred(series,day,alfred_key,get)}
            except Exception as err:
                # Do not print an exception message which might include the URL or key.
                sources['alfred_'+series]={'state':'unavailable','error':type(err).__name__}
    if search:
        from search_news import collect
        with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
            jobs={provider:pool.submit(collect,provider,asof) for provider in ('tavily','serpapi')}
            for provider,job in jobs.items():
                sources[provider+'_gold_news']=job.result()
    if market_context:
        from market_context import eur_usd, tokenized_gold
        with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
            fx=pool.submit(eur_usd, asof)
            cg=pool.submit(tokenized_gold, asof)
            sources.update(frankfurter_eurusd=fx.result(),coingecko_gold_tokens=cg.result())
    if edgar:
        from edgar_gold import collect as edgar_collect
        sources.update(edgar_collect(asof))
    return {'schema':'smc-gold-radar/1','asset':'XAU/USD','collected_at':asof.isoformat(),'mode':'context_only','signals_enabled':False,'sources':sources}

if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('--pretty',action='store_true')
    p.add_argument('--fred-cache');p.add_argument('--search',action='store_true');p.add_argument('--market-context',action='store_true');p.add_argument('--edgar',action='store_true');x=p.parse_args();print(json.dumps(run(fred_cache=x.fred_cache,alfred_key=os.environ.get('FRED_API_KEY'),search=x.search,market_context=x.market_context,edgar=x.edgar),indent=2 if x.pretty else None,ensure_ascii=False))
