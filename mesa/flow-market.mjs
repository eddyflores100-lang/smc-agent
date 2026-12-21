import {delayedResult,ENTRY,EXIT} from './window.mjs'
import studies from './flow-studies.mjs'
import {parseBBO,confirmed} from './radar-engine.mjs'
import {forecast} from './model.mjs'
import {pairs,hour,vector,probability} from './flow-features.mjs'
import data from './flow-data.mjs'
export const version='hflow-v1'
const now=()=>Math.floor(Date.now()/1000)
const venues=['BTCUSD','EURUSD','GBPUSD','NAS100','XAUUSD']
const positive=v=>Number.isFinite(v)&&v>0
const recent=(s,t,age)=>Number.isFinite(s)&&s>=t-age&&s<=t+2
const safe=e=>/^(HTTP \d{3}|stale|invalid|incomplete)$/.test(e?.message)?e.message:'unavailable'
export function quote(raw,t){
  const {symbol,closeTime,openTime,lastPrice,bidPrice,askPrice,openPrice,quoteVolume,count}=raw??{}
  if(!pairs.includes(symbol)||!Number.isInteger(closeTime)||!Number.isInteger(openTime)||
    Math.abs(closeTime-openTime-86400000)>90000||!Number.isInteger(count)||count<1)throw Error('invalid')
  const [price,bid,ask,open,volume]=[lastPrice,bidPrice,askPrice,openPrice,quoteVolume].map(Number)
  if(![price,bid,ask,open,volume].every(positive)||bid>=ask||ask/bid>=1.02||Math.abs(price/bid-1)>.03)throw Error('invalid')
  const stamp=closeTime/1000
  if(!recent(stamp,t,90))throw Error('stale')
  return {pair:symbol,venue:'Binance',currency:'USDT',period:'24h',stamp,price,bid,ask,change:price/open-1,volume,count}
}
// The live venue is denominated in USD. Binance is used for archived research only.
// Never join a USD opening observation to a USDT close.
const names={BTCUSDT:'XBTUSD',ETHUSDT:'ETHUSD',SOLUSDT:'SOLUSD',XRPUSDT:'XRPUSD',BNBUSDT:'BNBUSD',PAXGUSDT:'PAXGUSD'}
const altVersion='kraken-usd-1'
async function kr(path,seconds){
  const res=await fetch('https://api.kraken.com/0/public/'+path,{redirect:'manual',signal:AbortSignal.timeout(5000),
    headers:{Accept:'application/json'},cf:{cacheEverything:seconds>0,cacheTtl:seconds}})
  if(!res.ok)throw Error('HTTP '+res.status)
  const stamp=Date.parse(res.headers.get('date'))/1000
  const json=await res.json()
  if(json.error?.length||!json.result)throw Error('invalid')
  return {stamp,body:json.result}
}
const keyFor=(pair,venue)=>venue==='Kraken'?names[pair]:pair
const versionFor=venue=>venue==='Kraken'?altVersion:version
export async function tickers(scheduled=false){
  return Promise.all(pairs.map(async pair=>{
    const label=pair.slice(0,-4)+'USD'
    try{
      const {stamp,body}=await kr('Depth?pair='+names[pair]+'&count=10',scheduled?0:14)
      const book=balance(seriesValue(body),stamp,null,now(),false)
      const {bid,ask}=book
      return {pair,symbol:label,venue:'Kraken',currency:'USD',price:(bid+ask)/2,bid,ask,stamp,book}
    }catch(e){return {pair,symbol:label,error:safe(e)}}
  }))
}
const seriesValue=obj=>Object.entries(obj).find(([k])=>k!=='last')?.[1]
export function usdBars(raw,slot,predict=false,audit=false){
  if(!Array.isArray(raw))throw Error('incomplete')
  const bars=raw.map(r=>({time:Number(r[0]),close:Number(r[4]),count:Number(r[7]),cash:Number(r[5])*Number(r[6])}))
    .filter(r=>r.time%3600===0&&r.time+3600<=slot&&positive(r.close)&&r.count>0)
  const window=bars.slice(-25)
  if(window.length!==25||window.some((b,i)=>b.time!==slot-(25-i)*3600))throw Error('incomplete')
  const day=window.slice(1)
  const out={bars:window.map(b=>[b.time+3600,b.close]),end:slot,
    volume:day.every(b=>positive(b.cash))?day.reduce((n,b)=>n+b.cash,0):null,
    count:day.reduce((n,b)=>n+b.count,0),change:window.at(-1).close/window[0].close-1}
  if((audit||predict)&&bars.length>=100){
    const trials=[]
    const m=forecast(bars,slot,v=>trials.push(v))
    const p=m.estimate?.p
    if(predict&&m.closed===slot&&Number.isFinite(p))Object.assign(out,{p,side:Math.abs(p-.5)>=.05?Math.sign(p-.5):0})
    if(audit){
      const complete=trials.filter(x=>x.result!==0&&x.at+3600<=slot)
      const filtered=complete.filter(x=>Math.abs(x.smc-.5)>=.05)
      out.recentAudit={hours:complete.length,n:filtered.length,hits:filtered.filter(x=>Math.sign(x.smc-.5)===x.result).length,
        up:filtered.filter(x=>x.result===1).length,first:complete[0]?.at??null,last:complete.at(-1)?.at??null}
    }
  }
  return out
}
export function trades(raw,t){
  if(!Array.isArray(raw))throw Error('invalid')
  let buy=0,cash=0,trades=0,start=t,last=0
  for(const [p,v,stamp,side] of raw){
    if(!recent(stamp,t,3600)||!positive(+p)||!positive(+v)||!['b','s'].includes(side))continue
    const n=p*v
    start=Math.min(start,stamp);last=Math.max(last,stamp)
    cash+=n;trades++;if(side==='b')buy+=n
  }
  if(!recent(last,t,3600)||trades<3||!positive(cash))throw Error('incomplete')
  return {flow:buy/cash,cash,trades,start,last,tradePrice:+raw.find(r=>r[2]===last)[0]}
}
async function historyFor(k,slot,scheduled,predict){
  const url='OHLC?pair='+k+'&interval=60'
  const failed=[]
  for(const path of (predict||!scheduled?[url,url+'&since='+(slot-150*3600),url+'&since='+(slot-28*3600)]:[url+'&since='+(slot-28*3600),url])){
    try{
      const {body}=await kr(path,scheduled?0:45)
      const raw=seriesValue(body)
      const b=usdBars(raw,slot,predict,!scheduled)
      return {...b,historySize:raw.length,historyErrors:failed}
    }catch(e){failed.push(safe(e))}
  }
  throw Error(failed.at(-1))
}
async function krakenDetails(q,slot,scheduled,predict){
  const k=names[q.pair]
  const [b,c]=await Promise.allSettled([
    historyFor(k,slot,scheduled,predict),
    kr('Trades?pair='+k+'&count=500',scheduled?0:14).then(({body})=>trades(seriesValue(body),now()))
  ])
  return {book:q.book,barError:b.reason?safe(b.reason):null,
    flowError:c.reason?safe(c.reason):null,...b.value,...c.value}
}
export function balance(book,stamp,q,t,checkId=true){
  if((checkId&&!Number.isSafeInteger(book?.lastUpdateId))||!recent(stamp,t,90)||(q&&Math.abs(q.stamp-stamp)>90))throw Error('stale')
  function side(rows,sign){
    if(!Array.isArray(rows)||rows.length<10)throw Error('incomplete')
    let total=0,last=null
    for(const row of rows.slice(0,10)){
      const [price,size]=row.map(Number)
      if(!positive(price)||!positive(size)||(last!==null&&(price-last)*sign<=0))throw Error('invalid')
      last=price;total+=price*size
    }
    if(!positive(total))throw Error('invalid')
    return total
  }
  const bids=side(book.bids,-1),asks=side(book.asks,1)
  const buy=+book.bids[0][0],sell=+book.asks[0][0]
  if(buy>=sell||sell/buy>=1.02||(q&&(Math.abs(buy/q.bid-1)>.01||Math.abs(sell/q.ask-1)>.01)))throw Error('invalid')
  return {bids,asks,bid:buy,ask:sell,share:bids/(bids+asks),stamp}
}
export function series(raw,pair,slot){
  if(!pairs.includes(pair)||!Array.isArray(raw)||slot%3600!==0)throw Error('invalid')
  const bars=raw.map(hour).filter(b=>b&&b.at+3600<=slot).slice(-25)
  if(bars.length!==25||bars.at(-1).at+3600!==slot)throw Error('incomplete')
  const f=vector(bars)
  const p=probability(f,data[pair].model)
  if(p==null)throw Error('incomplete')
  const last=bars.at(-1)
  return {bars:bars.map(b=>[b.at+3600,b.close]),flow:last.taker/last.cash,cash:last.cash,trades:last.trades,
    end:slot,p,side:Math.abs(p-.5)>=data[pair].cut?Math.sign(p-.5):0}
}
export async function details(q,origin,scheduled=false){
  if(!q||q.error||!pairs.includes(q.pair))return {status:'quote'}
  const slot=origin-origin%3600
  return krakenDetails(q,slot,scheduled,scheduled&&origin===slot)
}
// Only the linear perpetual corresponding to the same USD instrument.
// Funding is reported by sign because the absolute units depend on the contract.
export function futuresSnapshot(body,t){
  const stamp=Date.parse(body?.serverTime)/1000
  const values=body?.ticker?[body.ticker]:body?.tickers
  if(!recent(stamp,t,180)||!Array.isArray(values)||body.result!=='success')return {}
  const selected={}
  for(const key of pairs){
    const symbol='PF_'+names[key]
    const obj=values.find(v=>typeof v?.symbol==='string'&&v.symbol.toUpperCase()===symbol)
    if(!obj||obj.suspended||!positive(obj.markPrice)||!positive(obj.indexPrice)||
       !Number.isFinite(obj.openInterest)||obj.openInterest<0||Math.abs(obj.markPrice/obj.indexPrice-1)>.1)continue
    selected[key]={symbol,stamp,venue:'Kraken',currency:'USD',mark:obj.markPrice,index:obj.indexPrice,openInterest:obj.openInterest,
      funding:Number.isFinite(obj.fundingRate)?Math.sign(obj.fundingRate):null}
  }
  return selected
}
// A USDT perpetual is a separate source of context. Never settle a USD call with it.
export function perpetualSnapshot(body,stamp,t){
  if(!Array.isArray(body)||!recent(stamp,t,90))return {}
  const list=body[0]?.universe,quotes=body[1]
  if(!Array.isArray(list)||!Array.isArray(quotes)||list.length!==quotes.length)return {}
  const parse=v=>typeof v==='string'&&/^-?\d+(?:\.\d+)?$/.test(v)?Number(v):NaN
  const contracts={}
  for(const key of pairs){
    const symbol=key.slice(0,-4)
    const i=list.findIndex(a=>a?.name===symbol)
    if(i<0||list[i].isDelisted||!quotes[i])continue
    const q=quotes[i]
    const [mark,index,openInterest,rate]=[q.markPx,q.oraclePx,q.openInterest,q.funding].map(parse)
    if(!positive(mark)||!positive(index)||!positive(openInterest)||Math.abs(mark/index-1)>.1)continue
    contracts[key]={symbol:symbol+'-PERP',venue:'Hyperliquid',currency:'USDT',stamp,mark,index,openInterest,
      rate:Number.isFinite(rate)?rate:null,funding:Number.isFinite(rate)?Math.sign(rate):null}
  }
  return contracts
}
async function contracts(){
  try{
    // Public, read-only info call. The HTTP Date indicates the response time, not an execution.
    const r=await fetch('https://api.hyperliquid.xyz/info',{method:'POST',redirect:'manual',
      headers:{'Content-Type':'application/json',Accept:'application/json'},
      body:JSON.stringify({type:'metaAndAssetCtxs'}),signal:AbortSignal.timeout(3800)})
    if(!r.ok)throw Error('HTTP '+r.status)
    const stamp=Date.parse(r.headers.get('date'))/1000
    const data=perpetualSnapshot(await r.json(),stamp,now())
    if(!Object.keys(data).length)throw Error('invalid')
    return {data}
  }catch(e){return {error:safe(e),data:{}}}
}
// The xyz contracts are separate instruments. Expose completed trades only and keep them
// out of spot forecasts. No order, account or symbol supplied by the caller is accepted.
const universe=[
  ['CL','Petróleo CL','materias'],['BRENT','Brent','materias'],['SILVER','Plata','materias'],
  ['COPPER','Cobre','materias'],['GOLD','Oro','materias'],['NATGAS','Gas natural','materias'],
  ['XYZ100','XYZ100','indices'],['SP500','SP500','indices'],['EUR','Euro','divisas'],['JPY','Yen','divisas'],
  ['NVDA','NVIDIA','acciones'],['TSLA','Tesla','acciones'],['AAPL','Apple','acciones'],
  ['MSFT','Microsoft','acciones'],['GOOGL','Alphabet','acciones'],['AMZN','Amazon','acciones']
]
export function contractBars(raw,coin,slot){
  if(!Array.isArray(raw)||!Number.isSafeInteger(slot)||slot%300)throw Error('invalid')
  const map=new Map()
  for(const b of raw){
    if(!Number.isSafeInteger(b.t)||b.t%300000||b.t<1000*(slot-3900)||b.t>=1000*slot)continue
    if(b.s!==coin||b.i!=='5m'||b.T!==b.t+299999||!Number.isSafeInteger(b.n)||b.n<0)throw Error('invalid')
    const end=b.t/1000+300
    if(map.has(end))throw Error('invalid')
    if(!b.n)continue
    const [open,high,low,close,size]=[b.o,b.h,b.l,b.c,b.v].map(Number)
    if(![open,high,low,close,size].every(positive)||Math.max(open,close)>high||Math.min(open,close)<low)throw Error('invalid')
    map.set(end,{close,n:b.n})
  }
  const seen=[...map.keys()].filter(k=>k>slot-3600).sort((a,b)=>b-a)
  const last=seen[0]??null
  const change=delay=>map.has(slot)&&map.has(slot-delay)?map.get(slot).close/map.get(slot-delay).close-1:null
  return {last,close:map.get(last)?.close??null,n:map.get(slot)?.n??0,intervals:seen.length,
    trades:seen.reduce((total,k)=>total+map.get(k).n,0),short:change(900),hour:change(3600)}
}
async function xyz(body){
  const r=await fetch('https://api.hyperliquid.xyz/info',{method:'POST',redirect:'manual',
    headers:{'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify(body),
    signal:AbortSignal.timeout(4000)})
  if(!r.ok)throw Error('HTTP '+r.status)
  if(!recent(Date.parse(r.headers.get('date'))/1000,now(),90))throw Error('stale')
  return r.json()
}
export async function exchangeHours(t=now()){
  const slot=t-t%300
  const [meta]=await xyz({type:'metaAndAssetCtxs',dex:'xyz'})
  if(!Array.isArray(meta?.universe))throw Error('invalid')
  const listed=new Set(meta.universe.filter(c=>!c.isDelisted).map(c=>c.name))
  const selected=universe.filter(([key])=>listed.has('xyz:'+key))
  const rows=await Promise.all(selected.map(async ([key,label,group])=>{
    const coin='xyz:'+key
    try{
      const bars=await xyz({type:'candleSnapshot',req:{coin,interval:'5m',startTime:1000*(slot-3900),endTime:slot*1000-1}})
      return {coin,label,group,...contractBars(bars,coin,slot)}
    }catch(e){return {coin,label,group,error:safe(e)}}
  }))
  if(!rows.some(r=>!r.error))throw Error('incomplete')
  return {slot,source:'Hyperliquid · xyz',rows,checked:now()}
}
// Independent, prospective comparator. Evidence must be present BEFORE its hourly close.
// Missing data are distinct from a measured lack of agreement. No late reconstruction.
export function orderFlowTest(d,slot,issued){
  if(slot%3600!==0||issued<slot||issued>slot+90||!recent(d.book?.stamp,issued,55)||
      !recent(d.last,issued,120)||!Number.isSafeInteger(d.trades)||d.trades<20||
      !Number.isFinite(d.cash)||d.cash<=0||![d.book.share,d.flow].every(v=>Number.isFinite(v)&&v>=0&&v<=1))return null
  if(d.book.share>=.55&&d.flow>=.55)return 1
  if(d.book.share<=.45&&d.flow<=.45)return -1
  return 0
}
export function sample(q,d,slot,issued){
  if(!q||q.error||!pairs.includes(q.pair)||!Number.isSafeInteger(slot)||slot%300||issued<slot||
      issued>slot+90||!recent(q.stamp,issued,55)||q.stamp<slot-55||!positive(q.bid)||!(q.ask>q.bid))return null
  const {book,flow,cash,trades,end}=d
  const ready=slot%3600===0&&slot===end&&Number.isFinite(d.p)&&d.p>=0&&d.p<=1&&[-1,0,1].includes(d.side)
  const payload={book,flow,cash,trades,end,start:d.start,last:d.last,price:q.price,tradePrice:d.tradePrice,change:d.change,volume:d.volume,count:d.count,
    barError:d.barError||null,flowError:d.flowError||null,futuresError:d.futuresError||null,
    futures:d.futures||null,flowVersion:slot%3600===0?(q.venue==='Kraken'?2:1):null,flowSide:orderFlowTest(d,slot,issued),
    p:ready?d.p:null,side:ready?d.side:null}
  return [versionFor(q.venue),keyFor(q.pair,q.venue),slot,q.stamp,issued,q.bid,q.ask,JSON.stringify(payload)]
}
export async function recordFlow(env,event){
  const slot=Math.floor(event.scheduledTime/300000)*300
  if(!Number.isSafeInteger(slot)||now()<slot||now()>slot+80)return
  const [quotes,f]=await Promise.all([tickers(true),contracts()])
  const jobs=await Promise.all(quotes.map(async q=>{
    if(q.error)return null
    const d=await details(q,slot,true)
    if(!d.book)return null
    const row=sample(q,{...d,futures:f.data[q.pair],futuresError:f.data[q.pair]?null:(f.error||'incomplete')},slot,now())
    return row?env.HISTORY.prepare('INSERT OR IGNORE INTO flow_ticks(version,pair,slot,stamp,issued,bid,ask,payload) VALUES(?,?,?,?,?,?,?,?)').bind(...row):null
  }))
  if(jobs.some(Boolean))await env.HISTORY.batch(jobs.filter(Boolean))
}
export function result(row,t){
  if(row.flowVersion===2)return delayedResult(row,t)
  if(row.side==null)return 'incomplete'
  if(row.side===0)return 'pass'
  if(t<row.slot+3600||(!row.closeStamp&&t<row.slot+3690))return 'pending'
  if(!row.closeStamp||Math.abs(row.closeStamp-row.stamp-3600)>90||row.closeStamp<=row.issued||
    row.issued<row.slot||row.issued>row.slot+90||!positive(row.endBid)||!(row.endAsk>row.endBid))return 'missing'
  const delta=Math.round((row.endBid+row.endAsk)*1e8)-Math.round((row.bid+row.ask)*1e8)
  if(!delta)return 'flat'
  return Math.sign(delta)===row.side?'hit':'miss'
}
// A target is evaluated per instrument and per method. Never pool correlated markets to qualify.
export function progress(rows){
  const closed=rows.filter(r=>['hit','miss'].includes(r.outcome))
  const selected=rows.filter(r=>r.side===1||r.side===-1).length
  const missing=rows.filter(r=>r.outcome==='missing').length
  const n=closed.length,hits=closed.filter(r=>r.outcome==='hit').length
  const rises=closed.filter(r=>r.endBid+r.endAsk>r.bid+r.ask).length
  const constant=Math.max(rises,n-rises)
  const weeks=new Set(closed.map(r=>Math.floor((r.slot+3*86400)/604800))).size
  const span=n?closed.reduce((x,r)=>Math.max(x,r.flowVersion===2?r.closeStamp:r.slot+3600),0)-closed.reduce((x,r)=>Math.min(x,r.flowVersion===2?r.stamp:r.slot),Infinity):0
  const coverage=rows.length?selected/rows.length:0
  const goal=confirmed({hits,n,span,weeks,coverage,better:hits>constant,missing})
  return {n,hits,constant,weeks,span,coverage,selected,missing,goal}
}
export async function ledger(db,pair,t,venue){
  const delayed=venue==='Kraken'
  const sql=`SELECT a.slot,a.issued,a.stamp inputStamp,i.stamp,i.bid,i.ask,json_extract(a.payload,'$.side') side,
    json_extract(a.payload,'$.p') p,json_extract(a.payload,'$.flowVersion') flowVersion,
    json_extract(a.payload,'$.flowSide') flowSide,b.bid endBid,b.ask endAsk,b.stamp closeStamp
    FROM flow_ticks a
    LEFT JOIN flow_ticks i ON i.slot=a.slot+? AND i.pair=a.pair AND i.version=a.version AND i.issued<=?
    LEFT JOIN flow_ticks b ON b.slot=a.slot+? AND b.pair=a.pair AND b.version=a.version AND b.issued<=?
    WHERE a.version=? AND a.pair=? AND a.slot%3600=0 AND a.issued<=? ORDER BY a.slot DESC`
  const {results}=await db.prepare(sql).bind(delayed?ENTRY:0,t,delayed?EXIT:3600,t,versionFor(venue),keyFor(pair,venue),t).all()
  const rows=results.filter(r=>!delayed||r.flowVersion===2).map(r=>({...r,outcome:result(r,t)}))
  const counted=rows.filter(r=>r.outcome==='hit'||r.outcome==='miss')
  const eligible=rows.filter(r=>r.flowVersion===(delayed?2:1))
  const checks=eligible.map(r=>({...r,side:r.flowSide,outcome:result({...r,side:r.flowSide},t)}))
  const resolved=checks.filter(r=>['hit','miss'].includes(r.outcome))
  const flowTest={hours:eligible.length,valid:checks.filter(r=>r.side!=null).length,n:resolved.length,
    hits:resolved.filter(r=>r.outcome==='hit').length,above:resolved.filter(r=>r.outcome==='hit'&&
      (r.side===1?r.endBid>r.ask:r.endAsk<r.bid)).length,
    up:resolved.filter(r=>r.endBid+r.endAsk>r.bid+r.ask).length,
    progress:progress(checks),latest:checks.length?{slot:checks[0].slot,side:checks[0].side,outcome:checks[0].outcome}:null}
  return {protocol:delayed?2:1,excluded:results.length-rows.length,flowTest,progress:progress(rows),hours:rows.length,n:counted.length,hits:counted.filter(r=>r.outcome==='hit').length,
    above:counted.filter(r=>r.side===1?r.endBid>r.ask:r.endAsk<r.bid).length,
    missing:rows.filter(r=>r.outcome==='missing').length,recent:rows.slice(0,24)}
}
// Old ledger is in USD and may have records from before exit prices were saved.
// Admit only independently recomputable outcomes and never mix these with the exchange.
export function challengers(closed){
  const results={}
  for(const key of ['context','bayes','ensemble','trend','neural']){
    const eligible=closed.filter(r=>{
      if(key==='trend')return [-1,1].includes(r.trend)
      if(key==='neural'&&!(r.created>=r.at&&r.created<r.at+1200))return false
      return Number.isFinite(r[key])&&r[key]>=0&&r[key]<=1&&r[key]!==.5
    })
    const side=r=>key==='trend'?r.trend:Math.sign(r[key]-.5)
    results[key]={
      n:eligible.length,up:eligible.filter(r=>r.outcome===1).length,
      hits:eligible.filter(r=>side(r)===r.outcome).length,
      base:eligible.filter(r=>Math.sign(r.p-.5)===r.outcome).length,
      disagreements:eligible.filter(r=>Math.sign(r.p-.5)!==side(r)).length
    }
  }
  return results
}
async function directFX(symbol,t){
  try{
    const url='https://forex-data-feed.swissquote.com/public-quotes/bboquotes/instrument/'+symbol.slice(0,3)+'/USD'
    const res=await fetch(url,{redirect:'manual',cf:{cacheEverything:true,cacheTtl:30},headers:{Accept:'application/json'},signal:AbortSignal.timeout(3500)})
    if(!res.ok)return null
    const value=parseBBO(await res.json(),t)
    if(!value||value.mid<.1||value.mid>10)return null
    return {mid:value.mid,stamp:value.stamp}
  }catch{return null}
}
export async function legacy(db){
  const sql=`SELECT symbol,at,outcome,exit_price exitPrice,json_extract(snapshot,'$.price') price,
    json_extract(snapshot,'$.recorded') issued,json_extract(snapshot,'$.smc') p,json_extract(snapshot,'$.trend') trend,
    json_extract(snapshot,'$.bayes') bayes,json_extract(snapshot,'$.context.p') context,
    json_extract(snapshot,'$.candidate') ensemble,json_extract(snapshot,'$.gravity.recorded') created,
    json_extract(snapshot,'$.gravity.trial.p') neural
    FROM prediction_history WHERE at>=? ORDER BY at DESC`
  const t=now()
  const {results}=await db.prepare(sql).bind(t-90*86400).all()
  const cot=await db.prepare("SELECT created,json_extract(payload,'$.cot') positions FROM gravity_cache WHERE asset='context'").first()
  const positions=cot&&recent(cot.created,t,7*86400)?JSON.parse(cot.positions||'{}'):{}
  return venues.map(symbol=>{
    const rows=results.filter(r=>r.symbol===symbol)
    const closed=rows.filter(r=>r.issued>=r.at&&r.issued<r.at+1200&&Number.isFinite(r.p)&&r.p>=0&&r.p<=1&&r.p!==.5&&
      positive(r.price)&&positive(r.exitPrice)&&[1,-1].includes(r.outcome)&&Math.sign(r.exitPrice-r.price)===r.outcome)
    const observed=rows.find(r=>positive(r.price)&&r.at<=t&&r.issued>=r.at&&r.issued<r.at+1200)
    const pos=positions?.[symbol]
    const d=Date.parse(pos?.day)/1000
    return {symbol,methods:challengers(closed),position:pos&&Number.isFinite(pos.net)&&Math.abs(pos.net)<=1&&recent(d,t,15*86400)?{asOf:pos.day,value:pos.net}:null,
      lastQuote:observed?{price:observed.price,at:observed.at}:null,n:closed.length,logged:rows.length,up:closed.filter(r=>r.outcome>0).length,
      hits:closed.filter(r=>Math.sign(r.p-.5)===r.outcome).length,trend:closed.filter(r=>r.trend===r.outcome).length,
      last:closed[0]?.at??null}
  })
}
// Use an identical observation slot for every comparison. A missing quote creates a gap.
export async function marketScan(db,t){
  const latest=t-t%300,hr=t-t%3600
  const slots=new Set(Array.from({length:24},(_,i)=>hr-i*3600))
  for(const s of [...slots])slots.add(s+ENTRY)
  for(const s of [latest,latest-300])for(const delay of [0,300,900,3600])slots.add(s-delay)
  const ids=pairs.map(k=>names[k])
  const params=xs=>xs.map(()=>'?').join(',')
  const query=`SELECT pair,slot,stamp,issued,bid,ask,json_extract(payload,'$.side') side,
    json_extract(payload,'$.flowSide') flowSide,json_extract(payload,'$.flowVersion') flowVersion,
    json_extract(payload,'$.last') lastTrade,json_extract(payload,'$.flow') flow,json_extract(payload,'$.futures') contract
    FROM flow_ticks WHERE version=? AND pair IN (${params(ids)}) AND slot IN (${params([...slots])}) AND issued<=?`
  const {results}=await db.prepare(query).bind(altVersion,...ids,...slots,t).all()
  const index=new Map(results.map(r=>[r.pair+'-'+r.slot,r]))
  const get=(k,s)=>index.get(k+'-'+s)
  const slot=[latest,latest-300].find(s=>ids.some(k=>get(k,s)))
  const assets=pairs.map(k=>{
    const name=names[k],symbol=k.slice(0,-4),r=get(name,slot)
    if(!r||!recent(r.stamp,t,400))return {symbol}
    const movement=delay=>{
      const old=get(name,slot-delay)
      if(!old||Math.abs(r.stamp-old.stamp-delay)>90)return null
      return (r.bid+r.ask)/(old.bid+old.ask)-1
    }
    const flow=recent(r.lastTrade,r.issued,120)&&Number.isFinite(r.flow)&&r.flow>=0&&r.flow<=1?r.flow:null
    const interest=delay=>{
      const a=JSON.parse(get(name,slot-delay)?.contract||'null'),b=JSON.parse(r.contract||'null')
      if(!a||!b||a.venue!==b.venue||a.currency!==b.currency||a.symbol!==b.symbol||b.venue!=='Hyperliquid'||
        !positive(a.openInterest)||!positive(b.openInterest)||!positive(a.stamp)||!positive(b.stamp)||
        Math.abs(b.stamp-a.stamp-delay)>90)return null
      return b.openInterest/a.openInterest-1
    }
    return {symbol,stamp:r.stamp,short:movement(900),hour:movement(3600),spread:20000*(r.ask-r.bid)/(r.ask+r.bid),flow,
      interest5:interest(300),interest15:interest(900),interest60:interest(3600)}
  })
  function summary(field){
    const v={hours:0,valid:0,pass:0,pending:0,flat:0,missing:0,n:0,hits:0,above:0,up:0}
    for(const a of results){
      if(a.slot%3600!==0||a.slot<=t-86400||a.flowVersion!==2)continue
      v.hours++
      const side=a[field]
      if(![-1,0,1].includes(side))continue
      v.valid++
      const i=get(a.pair,a.slot+ENTRY),b=get(a.pair,a.slot+EXIT)
      const outcome=delayedResult({slot:a.slot,issued:a.issued,side,bid:i?.bid,ask:i?.ask,stamp:i?.stamp,
        endBid:b?.bid,endAsk:b?.ask,closeStamp:b?.stamp},t)
      if(outcome==='hit'||outcome==='miss'){
        v.n++
        if(outcome==='hit')v.hits++
        if(side===1?b.bid>i.ask:b.ask<i.bid)v.above++
        if(b.bid+b.ask>i.bid+i.ask)v.up++
      }else v[outcome]++
    }
    return v
  }
  return {slot:slot??null,assets,model:summary('side'),flow:summary('flowSide')}
}
export async function dashboard(env,pair){
  if(!pairs.includes(pair))pair=pairs.find(k=>k.slice(0,-4)===pair)
  if(!pair)return null
  const t=now()
  const [quotes,old,eur,gbp,f,scan]=await Promise.all([tickers(),legacy(env.HISTORY).catch(()=>null),directFX('EURUSD',t),directFX('GBPUSD',t),contracts(),marketScan(env.HISTORY,t).catch(()=>null)])
  if(old)for(const r of old)r.fx=r.symbol==='EURUSD'?eur:r.symbol==='GBPUSD'?gbp:null
  const q=quotes.find(v=>v.pair===pair)
  const [selected,stats]=await Promise.all([details(q,t),ledger(env.HISTORY,pair,t,'Kraken').catch(()=>null)])
  const publicQuotes=quotes.map(({pair:alias,symbol,book,...q})=>({...q,pair:symbol}))
  return {now:now(),version:altVersion,protocol:2,experiments:{temporal:studies.temporal[pair],derivatives:studies.derivatives[pair.slice(0,-4)]??null,kraken:studies.kraken[pair.slice(0,-4)]??null},pair:q.symbol,quotes:publicQuotes,selected,scan,futures:f.data[pair]??null,futuresError:f.data[pair]?null:(f.error||'incomplete'),legacy:old,live:stats,historyPair:pair,history:data[pair].stats}
}

// Download only stored market data. Requesting a file never triggers a forecast.
const iso=t=>Number.isFinite(t)?new Date(t*1000).toISOString():''
const num=x=>Number.isFinite(x)?x:''
const direction=x=>x===1?'sube':x===-1?'baja':x===0?'sin_senal':''
const verdict={missing:'sin_cierre',flat:'empate',hit:'acierto',miss:'error',pass:'sin_senal',incomplete:'sin_calculo',pending:'pendiente'}
export async function exportFlow(db,filter,t=now()){
  const requested=pairs.filter(k=>filter==null||filter===k.slice(0,-4))
  if(!requested.length)return null
  const lines=['par,origen_utc,libro_utc,guardado_utc,fuente_precio,bid_usd,ask_usd,medio_usd,libro_compra_fraccion,inicio_muestra_utc,fin_muestra_utc,operaciones,importe_usd,compras_fraccion,marca_perpetuo_usd,interes_abierto,perpetuo_utc,modelo,resultado_modelo,regla_flujo,resultado_flujo,cierre_utc,bid_final,ask_final,estimacion_alza,indice_perpetuo_usd,signo_financiacion,fuente_perpetuo,marca_perpetuo_usdt,indice_perpetuo_usdt,tasa_financiacion_fraccion,protocolo,entrada_utc,bid_entrada,ask_entrada']
  const sql=`SELECT a.slot,a.stamp,a.issued,a.bid,a.ask,a.payload,i.bid entryBid,i.ask entryAsk,i.stamp entryStamp,
    b.bid endBid,b.ask endAsk,b.stamp closeStamp FROM flow_ticks a
    LEFT JOIN flow_ticks i ON a.slot%3600=0 AND i.pair=a.pair AND i.version=a.version AND i.slot=a.slot+300 AND i.issued<=?
    LEFT JOIN flow_ticks b ON a.slot%3600=0 AND b.pair=a.pair AND b.version=a.version AND b.slot=a.slot+3900 AND b.issued<=?
    WHERE a.version=? AND a.pair=? AND a.slot>? AND a.issued<=? ORDER BY a.slot DESC`
  for(const pair of requested){
    const {results}=await db.prepare(sql).bind(t,t,altVersion,names[pair],t-86400,t).all()
    for(const r of results){
      const x=JSON.parse(r.payload),hourly=r.slot%3600===0
      const usdt=x.futures?.currency==='USDT'
      const current=hourly&&x.flowVersion===2
      const score=side=>current?verdict[delayedResult({slot:r.slot,issued:r.issued,side,bid:r.entryBid,ask:r.entryAsk,stamp:r.entryStamp,
        endBid:r.endBid,endAsk:r.endAsk,closeStamp:r.closeStamp},t)]:hourly?'serie_anterior':''
      lines.push([pair.slice(0,-4)+'USD',iso(r.slot),iso(r.stamp),iso(r.issued),x.book?.bid?'Kraken_depth':'Kraken_ticker',
        num(r.bid),num(r.ask),num((r.bid+r.ask)/2),num(x.book?.share),iso(x.start),iso(x.last),num(x.trades),
        num(x.cash),num(x.flow),usdt?'':num(x.futures?.mark),num(x.futures?.openInterest),iso(x.futures?.stamp),
        direction(x.side),score(x.side),direction(x.flowSide),score(x.flowSide),
        current?iso(r.closeStamp):'',current?num(r.endBid):'',current?num(r.endAsk):'',num(x.p),usdt?'':num(x.futures?.index),num(x.futures?.funding),
        x.futures?(usdt?(x.futures.venue==='Hyperliquid'?'Hyperliquid':'Bitget'):'Kraken'):'',usdt?num(x.futures.mark):'',usdt?num(x.futures.index):'',num(x.futures?.rate),
        hourly?(current?'kraken_5_65_v2':'anterior'):'',current?iso(r.entryStamp):'',current?num(r.entryBid):'',current?num(r.entryAsk):''].join(','))
    }
  }
  return lines.join('\r\n')+'\r\n'
}
