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
export const assets=['EURUSD','GBPUSD','BTCUSD','XAUUSD','NAS100']
export async function report(symbol,env){
  const feeds={canada,sofr,odds:marketOdds,treasury,fx,bitcoin,kraken,gold,mood,model:async()=>{
    const r=await env.SMC.fetch('https://smc.utalabs.tech/api/analyze?symbol='+symbol+'&tf=1h',{signal:AbortSignal.timeout(9500)})
    if(!r.ok)throw Error()
    const data=await r.json()
    if(data.symbol!==symbol||data.source!=='yahoo')throw Error()
    return forecast(data.candles)
  }}
  const entries=await Promise.all(Object.entries(feeds).map(async([key,fn])=>{
    try{return [key,await fn()]}catch{return [key,null]}
  }))
  return {symbol,asOf:new Date().toISOString(),...Object.fromEntries(entries)}
}
