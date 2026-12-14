import {forecast} from './model.mjs'
const urls={
  "frank": "https://api.frankfurter.dev/v2/rates?base=USD&quotes=EUR,GBP,JPY&providers=ECB",
  "usa": "https://home.treasury.gov/resource-center/data-chart-center/interest-rates/pages/xml?data=daily_treasury_yield_curve&field_tdr_date_value_month=202612",
  "cb": "https://api.exchange.coinbase.com/products/BTC-USD/ticker",
  "kr": "https://api.kraken.com/0/public/Ticker?pair=XBTUSD",
  "alt": "https://api.alternative.me/fng/?limit=1",
  "gold": "https://api.gold-api.com/price/XAU",
  "eur": "https://api.frankfurter.dev/v1/latest?base=USD&symbols=EUR,GBP,JPY"
}
const number=x=>{const v=Number(x);if(x==null || x==='' || !Number.isFinite(v))throw Error();return v}
const price=x=>{const v=number(x);if(v<=0)throw Error();return v}
const date=s=>new Date(s).toISOString()
export async function external(url,ttl=60,xml=false){
  const r=await fetch(url,{cf:{cacheEverything:true,cacheTtl:ttl},signal:AbortSignal.timeout(5500),redirect:'manual'})
  if(!r.ok)throw Error()
  return xml?r.text():r.json()
}
async function canada(){
  const data=await external('https://www.bankofcanada.ca/valet/observations/FXUSDCAD,FXEURCAD,FXGBPCAD/json?recent=1',3600)
  const row=data.observations.at(-1)
  return {date:date(row.d),eur:price(row.FXEURCAD.v)/price(row.FXUSDCAD.v),gbp:price(row.FXGBPCAD.v)/price(row.FXUSDCAD.v)}
}
export async function effr(){
  const {refRates:[a,b]}=await external('https://markets.newyorkfed.org/api/rates/unsecured/effr/last/2.json',3600)
  if(a.type!=='EFFR'||b.type!=='EFFR')throw Error()
  return {date:date(a.effectiveDate),value:number(a.percentRate),change:Math.round(100*(number(a.percentRate)-number(b.percentRate)))}
}
export function bookData(book,stamp=Date.now()){
  const side=(levels,dir)=>{
    const ten=levels.slice(0,10).map(([p,v])=>[price(p),price(v)])
    if(ten.length!==10||ten.some(([p],i)=>i&&dir*(p-ten[i-1][0])<0))throw Error()
    return {best:ten[0][0],size:ten.reduce((s,[,v])=>s+v,0)}
  }
  const bid=side(book.bids,-1),ask=side(book.asks,1),mid=(bid.best+ask.best)/2
  if(ask.best<=bid.best||ask.best>bid.best*1.02)throw Error()
  return {date:date(stamp),mid,spread:(ask.best-bid.best)/mid*10000,imbalance:(bid.size-ask.size)/(bid.size+ask.size)}
}
export async function depth(venue){
  const cb=venue==='cb'
  const res=await fetch(cb?'https://api.exchange.coinbase.com/products/BTC-USD/book?level=2':'https://api.kraken.com/0/public/Depth?pair=XBTUSD&count=10',
    {redirect:'manual',cf:{cacheEverything:true,cacheTtl:15},signal:AbortSignal.timeout(3800)})
  if(!res.ok)throw Error()
  const data=await res.json()
  const t=Date.parse(res.headers.get('date'))
  if(!Number.isFinite(t)||Math.abs(Date.now()-t)>120000)throw Error()
  return bookData(cb?data:Object.values(data.result)[0],t)
}
async function sofr(){
  const {refRates:[a,b]}=await external('https://markets.newyorkfed.org/api/rates/secured/sofr/last/2.json',3600)
  return {date:date(a.effectiveDate),value:number(a.percentRate),change:Math.round((number(a.percentRate)-number(b.percentRate))*100)}
}
export async function marketOdds(now=Date.now()){
  const start=Math.floor(now/3600000)*3600,slug='btc-updown-1h-'+start
  const d=await external('https://gamma-api.polymarket.com/markets/slug/'+slug,60)
  const labels=JSON.parse(d.outcomes),values=JSON.parse(d.outcomePrices).map(number)
  const probability=values[labels.indexOf('Up')]
  const age=now-Date.parse(d.updatedAt)
  if(d.slug!==slug||!d.active||d.closed||Date.parse(d.endDate)!==(start+3600)*1000||
    !(age>=-60000&&age<=1200000)||!(probability>=0&&probability<=1)||!labels.includes('Down')||
    values.length!==2||Math.abs(values[0]+values[1]-1)>.01)throw Error()
  return {date:date(d.updatedAt),slug,probability,start,twap:/chainlink/i.test(d.description)&&/TWAP/.test(d.description)}
}
async function treasury(){
  const now=new Date()
  for(const delta of [0,-1]){
    const ym=new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth()+delta,1)).toISOString().slice(0,7).replace('-','')
    const xml=await external(urls.usa.replace(/\d{6}$/,ym),3600,true)
    const row=xml.split('<m:properties>').slice(1).at(-1)
    if(!row)continue
    const get=k=>row.split('<d:'+k+' ')[1].split('>')[1].split('<')[0]
    const two=number(get('BC_2YEAR')),ten=number(get('BC_10YEAR'))
    return {date:date(get('NEW_DATE')+'Z'),two,ten,spread:Math.round((ten-two)*100)}
  }
  throw Error()
}
async function fx(){
  const data=await external(urls.frank,3600)
  const get=k=>data.find(i=>i.quote===k&&i.base==='USD')
  return {date:date(get('EUR').date),eur:1/price(get('EUR').rate),gbp:1/price(get('GBP').rate),jpy:price(get('JPY').rate)}
}
async function bitcoin(){
  const data=await external(urls.cb,30)
  return {date:date(data.time),value:price(data.price)}
}
async function gold(){
  const data=await external(urls.gold,60)
  return {date:date(data.updatedAt),value:price(data.price)}
}
async function kraken(){
  const data=await external(urls.kr,30)
  return {date:date(Date.now()),value:price(data.result.XXBTZUSD.c[0])}
}
async function mood(){
  const [data]=(await external(urls.alt,1800)).data
  const value=number(data.value)
  if(value<0||value>100)throw Error()
  return {date:date(number(data.timestamp)*1000),value}
}
// Monthly series, capped by a shared four-hour D1 cache to respect the BLS public quota.
export async function labor(env,id){
  if(!['CUUR0000SA0','LNS14000000'].includes(id))throw Error()
  const key='bls:'+id, now=Date.now()
  const saved=await env.HISTORY.prepare('SELECT started,details FROM ai_runs WHERE slot=?').bind(key).first()
  if(saved&&now-saved.started<14400000)return JSON.parse(saved.details)
  const claim=await env.HISTORY.prepare("INSERT INTO ai_runs (slot,started,status) VALUES(?,?,'monthly') ON CONFLICT(slot) DO UPDATE SET started=excluded.started WHERE ai_runs.started<?").bind(key,now,now-14400000).run()
  if(!claim.meta.changes)return saved?.details?JSON.parse(saved.details):null
  try{
    const d=await external('https://api.bls.gov/publicAPI/v1/timeseries/data/'+id,14400)
    const series=d.Results.series[0]
    if(d.status!=='REQUEST_SUCCEEDED'||series.seriesID!==id)throw Error()
    const rows=series.data.filter(x=>/^M(0[1-9]|1[0-2])$/.test(x.period))
    const first=rows[0]
    const when=date(first.year+'-'+first.period.slice(1)+'-01')
    const prior=rows.find(x=>+x.year===+first.year-1&&x.period===first.period)
    const value=id==='CUUR0000SA0'?100*(price(first.value)/price(prior.value)-1):number(first.value)
    const report={date:when,value,month:true}
    await env.HISTORY.prepare('UPDATE ai_runs SET details=? WHERE slot=?').bind(JSON.stringify(report),key).run()
    return report
  }catch{
    await env.HISTORY.prepare('UPDATE ai_runs SET started=? WHERE slot=?').bind(now-14400000+1800000,key).run()
    return saved?.details?JSON.parse(saved.details):null
  }
}
export const assets=['EURUSD','GBPUSD','BTCUSD','XAUUSD','NAS100']
export async function report(symbol,env){
  const feeds={effr,...(symbol==='BTCUSD'?{coinDepth:()=>depth('cb'),krakenDepth:()=>depth('kr')}:{}),cpi:()=>labor(env,"CUUR0000SA0"),jobs:()=>labor(env,"LNS14000000"),canada,sofr,odds:marketOdds,treasury,fx,bitcoin,kraken,gold,mood,model:async()=>{
    const r=await env.SMC.fetch('https://smc.utalabs.tech/api/analyze?symbol='+symbol+'&tf=1h',{signal:AbortSignal.timeout(9500)})
    if(!r.ok)throw Error()
    const data=await r.json()
    if(data.symbol!==symbol||data.source!=='yahoo')throw Error()
    const m=forecast(data.candles)
    const byTime=new Map(data.candles.map(b=>[b.time,b]))
    return {...m,candles:m.history.map(([t])=>byTime.get(t))}
  }}
  const entries=await Promise.all(Object.entries(feeds).map(async([key,fn])=>{
    try{return [key,await fn()]}catch{return [key,null]}
  }))
  return {symbol,asOf:new Date().toISOString(),...Object.fromEntries(entries)}
}
