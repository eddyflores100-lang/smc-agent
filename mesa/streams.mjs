const base='https://raw.githubusercontent.com/eddyflores100-lang/smc-agent/market-models/forecasts/'
const revision='?format=markets1'
const assets=['BTCUSD','EURUSD','GBPUSD','XAUUSD','NAS100']
async function read(url,ttl,headers){
  const r=await fetch(url,{signal:AbortSignal.timeout(3800),redirect:'manual',
    ...(headers?{headers}:{cf:{cacheEverything:true,cacheTtl:ttl}})})
  if(!r.ok)throw Error('HTTP '+r.status)
  return r.json()
}
function within(v,lo,hi){
  if(v===null||v===''||!Number.isFinite(+v)||+v<lo||+v>hi)throw Error('Invalid datum')
  return +v
}
function recent(ts,now,limit){
  within(ts,now-limit,now+60)
}
async function query(name,fn){
  try{return [name,await fn(),null]}catch(e){return [name,null,/^HTTP [0-9]+$/.test(e.message)?e.message:'Sin validar']}
}
async function snapshot(env,key,now){
  let saved=null
  try{
    const r=await env.HISTORY.prepare('SELECT payload FROM gravity_cache WHERE asset=?').bind(key).first()
    if(r?.payload)saved=JSON.parse(r.payload)
  }catch{}
  // An older model may predate the shadow experts. Refresh it once eligible,
  // retaining the last complete version on a network error.
  if(saved?.created&&now-saved.created<20*3600&&(key==='context'||saved.committee?.v===1))return saved
  try{
    const item=await read(base+key+'.json'+revision,600)
    recent(item.created,now,72*3600)
    if(key==='context'?!item.markets:item.schema!==1||item.symbol!==key||item.testEnd>item.created||!item.results?.pool?.n)throw Error()
    if(saved?.created>=item.created)return saved
    if(env.HISTORY&&typeof env.HISTORY.batch==='function'){
      await env.HISTORY.prepare('INSERT INTO gravity_cache(asset,created,payload) VALUES(?,?,?) ON CONFLICT(asset) DO UPDATE SET payload=excluded.payload,created=excluded.created WHERE gravity_cache.created<excluded.created').bind(key,item.created,JSON.stringify(item)).run().catch(()=>{})
    }
    return item
  }catch{return saved}
}
export async function modelData(s,now,env){
  if(!assets.includes(s))return null
  try{
    const m=await snapshot(env,s,now)
    recent(m.created,now,3*86400)
    if(m.symbol!==s||m.schema!==1||m.testEnd>m.created||m.results.pool.n<100||m.xgb.length>100||m.lgb.length>100)throw Error()
    return m
  }catch{return null}
}
export function tape(items,now){
  const rows=items.filter(a=>a.time<=now+10&&a.time>=now-900&&Number.isFinite(a.usd)&&a.usd>0&&Math.abs(a.side)===1)
  if(rows.length<30)throw Error()
  const large=rows.filter(r=>r.usd>=100000)
  const volume=rows.reduce((s,r)=>s+r.usd,0)
  const value=large.reduce((s,r)=>s+r.usd,0)
  return {count:rows.length,large:large.length,share:value/volume,
    flow:large.reduce((s,r)=>s+r.side*r.usd,0)/volume}
}
async function activity(now){
  try{
    const d=await read('https://api.kraken.com/0/public/Trades?pair=XBTUSD&count=500',60)
    const items=d.result.XXBTZUSD.map(([p,v,t,side])=>({time:+t,usd:p*v,side:side==='b'?1:-1}))
    return {...tape(items,now),source:'Kraken'}
  }catch{
    const d=await read('https://api.exchange.coinbase.com/products/BTC-USD/trades?limit=300',60)
    // Coinbase reports maker side. Use the opposite for the aggressor.
    return {...tape(d.map(a=>({time:Date.parse(a.time)/1000,usd:a.price*a.size,side:a.side==='buy'?-1:1})),now),source:'Coinbase'}
  }
}
async function latest(ticker,now){
  const d=await read('https://query1.finance.yahoo.com/v8/finance/chart/'+encodeURIComponent(ticker)+'?range=5d&interval=1h',600)
  const r=d.chart.result[0],a=r.meta
  if(a.symbol!==ticker)throw Error()
  recent(a.regularMarketTime,now,4*86400)
  return {at:a.regularMarketTime,value:within(a.regularMarketPrice,.001,1e7)}
}
export async function sources(env,btc,now){
  const tasks=[query('context',async()=>{
    const data=await snapshot(env,'context',now)
    recent(data.created,now,36*3600)
    return data
  })]
  tasks.push(query('vix',()=>latest('^VIX',now)))
  if(env.FINNHUB_API_KEY)tasks.push(query('finnhub',async()=>{
    const data=await read('https://finnhub.io/api/v1/news?category=general',300,{'X-Finnhub-Token':env.FINNHUB_API_KEY})
    return {n:data.filter(x=>x.datetime<=now&&x.datetime>=now-86400).length}
  }))
  if(btc){
    tasks.push(query('tape',()=>activity(now)),query('cme',()=>latest('BTC=F',now)),query('krakenFutures',async()=>{
      const a=await read('https://futures.kraken.com/derivatives/api/v3/tickers',90)
      const t=a.tickers.find(t=>t.symbol==='PF_XBTUSD')
      recent(Date.parse(a.serverTime)/1000,now,600)
      const value=within(t.fundingRate,-10000,10000)/within(t.markPrice,1,1e8)
      return {oi:within(t.openInterest,1,1e10),funding:within(value,-.1,.1)}
    }),query('binance',async()=>{
      const root='https://fapi.binance.com/fapi/v1/'
      const [a,b]=await Promise.all(['openInterest','premiumIndex'].map(k=>read(root+k+'?symbol=BTCUSDT',90)))
      for(const o of [a,b]){if(o.symbol!=='BTCUSDT')throw Error();recent(o.time/1000,now,600)}
      return {oi:within(a.openInterest,1,1e9),funding:within(b.lastFundingRate,-.1,.1)}
    }),query('bybit',async()=>{
      const a=await read('https://api.bybit.com/v5/market/tickers?category=linear&symbol=BTCUSDT',90)
      const t=a.result.list[0];if(t.symbol!=='BTCUSDT'||a.retCode!==0)throw Error()
      recent(a.time/1000,now,600)
      return {oi:within(t.openInterest,1,1e9),funding:within(t.fundingRate,-.1,.1)}
    }),query('dvol',async()=>{
      const end=Math.floor(now/300)*300000
      const d=await read('https://www.deribit.com/api/v2/public/get_volatility_index_data?currency=BTC&resolution=3600&start_timestamp='+(end-10800000)+'&end_timestamp='+end,300)
      const bar=d.result.data.at(-1);recent(bar[0]/1000,now,7600)
      return within(bar[4],1,500)
    }))
  }
  const outputs=await Promise.all(tasks)
  const result=Object.fromEntries(outputs)
  result.issues=Object.fromEntries(outputs.filter(a=>a[2]).map(a=>[a[0],a[2]]))
  return {...result,finnhubConfigured:!!env.FINNHUB_API_KEY}
}
export function focus(data,s,now){
  const c=data.context||{},btc=s==='BTCUSD'
  const valid=(r,days)=>{const ts=Date.parse(r?.day)/1000;return ts<=now&&ts>=now-days*86400?r:null}
  return {issues:data.issues||{},vix:data.vix??valid(c.vix,5),gdeltAvailable:c.gdeltAvailable??null,asOf:c.created||null,news:c.markets?.[s]??null,cot:valid(c.cot?.[s],15),fred:valid(c.fred,7),
    finnhub:data.finnhub??null,finnhubConfigured:data.finnhubConfigured,
    ...(btc?{tape:data.tape,cme:data.cme??valid(c.cme,4),krakenFutures:data.krakenFutures,binance:data.binance,bybit:data.bybit,dvol:data.dvol}:{})}
}

export async function replayData(env,s,now){
  if(!assets.includes(s))return null
  const key='daily:'+s
  let a
  try{
    const saved=await env.HISTORY.prepare('SELECT payload FROM gravity_cache WHERE asset=?').bind(key).first()
    if(saved?.payload)a=JSON.parse(saved.payload)
    if(!a||now-a.created>23*3600){
      const item=await read(base.replace('/forecasts/','/replay/')+s+'.json?v=2',600)
      recent(item.created,now,72*3600)
      if(item.asset===s&&item.schema===1&&item.all?.n>=400&&item.next?.origin===item.end&&item.next.price>0&&item.next.pUp>=0&&item.next.pUp<=1&&item.created>(a?.created||0)){
        a=item
        await env.HISTORY.prepare('INSERT INTO gravity_cache(asset,created,payload) VALUES(?,?,?) ON CONFLICT(asset) DO UPDATE SET payload=excluded.payload,created=excluded.created WHERE gravity_cache.created<excluded.created').bind(key,a.created,JSON.stringify(a)).run()
      }
    }
  }catch{}
  if(!a||a.asset!==s||a.schema!==1||a.created>now+60)return null
  const settled=a.forward.filter(r=>Number.isFinite(r.actual)&&!r.late)
  const hits=settled.filter(r=>(r.actual-r.base)*(r.price-r.base)>0).length
  return {...a,forward:{n:settled.length,hits,pending:a.forward.filter(r=>r.actual==null).length,
    mae:settled.length?settled.reduce((v,r)=>v+Math.abs(r.error),0)/settled.length:null},
    fresh:now-a.created<36*3600&&now-Date.parse(a.end)/1000<5*86400}
}

export async function findSession(env,s,day){
  if(!assets.includes(s)||!/^20\d\d-\d\d-\d\d$/.test(day)||!Number.isFinite(Date.parse(day))||new Date(day).toISOString().slice(0,10)!==day||Date.parse(day)>Date.now())return null
  const year=day.slice(0,4)
  const now=Math.floor(Date.now()/1000)
  const info=await replayData(env,s,now)
  if(!info?.years?.[year])return null
  const key='sessions:'+s+':'+year
  const data=await env.HISTORY.prepare('SELECT created,payload FROM gravity_cache WHERE asset=?').bind(key).first()
  let rows
  if(data&&data.created===info.created)rows=JSON.parse(data.payload)
  else{
    rows=await read(base.replace('/forecasts/','/replay/')+s+'-'+year+'.json?v='+info.created,900)
    if(!Array.isArray(rows)||rows.length>366||rows.length!==info.years[year].n||!rows.every(r=>r.length===12&&r[0].slice(0,4)===year&&r[1]<r[0]&&r.slice(2).every(Number.isFinite)))throw Error('Unverified')
    await env.HISTORY.prepare('INSERT INTO gravity_cache(asset,created,payload) VALUES(?,?,?) ON CONFLICT(asset) DO UPDATE SET payload=excluded.payload,created=excluded.created WHERE gravity_cache.created<excluded.created').bind(key,info.created,JSON.stringify(rows)).run()
  }
  const a=rows.find(r=>r[0]===day)
  if(!a)return {closed:true,following:rows.find(r=>r[0]>day)?.[0]??null}
  const [date,origin,bp,move,lo,hi,technical,multi,raw,pUp,predicted,error]=a
  const start=predicted/(1+bp/1e4)
  return {day:date,origin,predicted,error,actual:predicted-error,base:start,pUp,lo:start*(1+lo/1e4),hi:start*(1+hi/1e4),
    withoutMacro:start*(1+technical/1e4),withMacro:start*(1+multi/1e4),unadjusted:start*(1+raw/1e4)}
}
