import {pairs,hour,vector,probability} from './flow-features.mjs'
import data from './flow-data.mjs'
export const version='hflow-v1'
const source='https://data-api.binance.vision/api/v3/'
const now=()=>Math.floor(Date.now()/1000)
const venues=['BTCUSD','EURUSD','GBPUSD','NAS100','XAUUSD']
const positive=v=>Number.isFinite(v)&&v>0
const recent=(s,t,age)=>Number.isFinite(s)&&s>=t-age&&s<=t+2
const safe=e=>/^(HTTP \d{3}|stale|invalid|incomplete)$/.test(e?.message)?e.message:'unavailable'
async function read(path,seconds){
  const response=await fetch(source+path,{redirect:'manual',signal:AbortSignal.timeout(5400),
    cf:{cacheEverything:seconds>0,cacheTtl:seconds},headers:{Accept:'application/json'}})
  if(!response.ok)throw Error('HTTP '+response.status)
  return {body:await response.json(),stamp:Date.parse(response.headers.get('date'))/1000}
}
export function quote(raw,t){
  const {symbol,closeTime,openTime,lastPrice,bidPrice,askPrice,openPrice,quoteVolume,count}=raw??{}
  if(!pairs.includes(symbol)||!Number.isInteger(closeTime)||!Number.isInteger(openTime)||
    Math.abs(closeTime-openTime-86400000)>90000||!Number.isInteger(count)||count<1)throw Error('invalid')
  const [price,bid,ask,open,volume]=[lastPrice,bidPrice,askPrice,openPrice,quoteVolume].map(Number)
  if(![price,bid,ask,open,volume].every(positive)||bid>=ask||ask/bid>=1.02||Math.abs(price/bid-1)>.03)throw Error('invalid')
  const stamp=closeTime/1000
  if(!recent(stamp,t,90))throw Error('stale')
  return {pair:symbol,stamp,price,bid,ask,change:price/open-1,volume,count}
}
export async function tickers(scheduled=false){
  try{
    const {body}=await read('ticker/24hr?symbols='+encodeURIComponent(JSON.stringify(pairs)),scheduled?0:12)
    if(!Array.isArray(body))throw Error('invalid')
    return pairs.map(pair=>{
      try{return quote(body.find(x=>x.symbol===pair),now())}catch(e){return {pair,error:safe(e)}}
    })
  }catch(e){return pairs.map(pair=>({pair,error:safe(e)}))}
}
export function balance(book,stamp,q,t){
  if(!Number.isSafeInteger(book?.lastUpdateId)||!recent(stamp,t,90)||Math.abs(q.stamp-stamp)>90)throw Error('stale')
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
  if(buy>=sell||sell/buy>=1.02||Math.abs(buy/q.bid-1)>.01||Math.abs(sell/q.ask-1)>.01)throw Error('invalid')
  return {bids,asks,share:bids/(bids+asks),stamp}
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
  const [depth,candles]=await Promise.allSettled([
    read('depth?symbol='+q.pair+'&limit=10',scheduled?0:14).then(({body,stamp})=>balance(body,stamp,q,now())),
    read('klines?symbol='+q.pair+'&interval=1h&limit=26&endTime='+(slot*1000-1),scheduled?0:300).then(({body})=>series(body,q.pair,slot))
  ])
  const {p,side,...observed}=candles.value||{}
  return {book:depth.value||null,depthError:depth.status==='rejected'?safe(depth.reason):null,
    barError:candles.status==='rejected'?safe(candles.reason):null,...observed,
    ...(scheduled&&origin===slot&&candles.value?{p,side}:{})}
}
export function sample(q,d,slot,issued){
  if(!q||q.error||!pairs.includes(q.pair)||!Number.isSafeInteger(slot)||slot%300||issued<slot||
      issued>slot+90||!recent(q.stamp,issued,55)||q.stamp<slot-55||q.bid>=q.ask)return null
  const {book,flow,cash,trades,end}=d
  const ready=slot%3600===0&&slot===end&&Number.isFinite(d.p)&&d.p>=0&&d.p<=1&&[-1,0,1].includes(d.side)
  const payload={book,flow,cash,trades,end,price:q.price,change:q.change,volume:q.volume,count:q.count,
    p:ready?d.p:null,side:ready?d.side:null}
  return [version,q.pair,slot,q.stamp,issued,q.bid,q.ask,JSON.stringify(payload)]
}
export async function recordFlow(env,event){
  const slot=Math.floor(event.scheduledTime/300000)*300
  if(!Number.isSafeInteger(slot)||now()<slot||now()>slot+80)return
  const quotes=await tickers(true)
  const jobs=await Promise.all(quotes.map(async q=>{
    if(q.error)return null
    const d=await details(q,slot,true)
    const row=sample(q,d,slot,now())
    return row?env.HISTORY.prepare('INSERT OR IGNORE INTO flow_ticks(version,pair,slot,stamp,issued,bid,ask,payload) VALUES(?,?,?,?,?,?,?,?)').bind(...row):null
  }))
  if(jobs.some(Boolean))await env.HISTORY.batch(jobs.filter(Boolean))
}
export function result(row,t){
  if(row.side==null)return 'incomplete'
  if(row.side===0)return 'pass'
  if(t<row.slot+3600||(!row.closeStamp&&t<row.slot+3690))return 'pending'
  if(!row.closeStamp||Math.abs(row.closeStamp-row.stamp-3600)>90||row.closeStamp<=row.issued||
    row.issued<row.slot||row.issued>row.slot+90||!positive(row.endBid)||!(row.endAsk>row.endBid))return 'missing'
  const delta=Math.round((row.endBid+row.endAsk)*1e8)-Math.round((row.bid+row.ask)*1e8)
  if(!delta)return 'flat'
  return Math.sign(delta)===row.side?'hit':'miss'
}
export async function ledger(db,pair,t){
  const sql=`SELECT a.slot,a.stamp,a.issued,a.bid,a.ask,json_extract(a.payload,'$.side') side,
    json_extract(a.payload,'$.p') p,b.bid endBid,b.ask endAsk,b.stamp closeStamp
    FROM flow_ticks a LEFT JOIN flow_ticks b ON b.slot=a.slot+3600 AND b.pair=a.pair AND b.version=a.version
    WHERE a.version=? AND a.pair=? AND a.slot%3600=0 ORDER BY a.slot DESC`
  const {results}=await db.prepare(sql).bind(version,pair).all()
  const rows=results.map(r=>({...r,outcome:result(r,t)}))
  const counted=rows.filter(r=>r.outcome==='hit'||r.outcome==='miss')
  return {hours:rows.length,n:counted.length,hits:counted.filter(r=>r.outcome==='hit').length,
    above:counted.filter(r=>r.side===1?r.endBid>r.ask:r.endAsk<r.bid).length,
    missing:rows.filter(r=>r.outcome==='missing').length,recent:rows.slice(0,24)}
}
// Old ledger is in USD and may have records from before exit prices were saved.
// Admit only independently recomputable outcomes and never mix these with the exchange.
export async function legacy(db){
  const sql=`SELECT symbol,at,outcome,exit_price exitPrice,json_extract(snapshot,'$.price') price,
    json_extract(snapshot,'$.recorded') issued,json_extract(snapshot,'$.smc') p,json_extract(snapshot,'$.trend') trend
    FROM prediction_history WHERE at>=? ORDER BY at DESC`
  const {results}=await db.prepare(sql).bind(now()-90*86400).all()
  return venues.map(symbol=>{
    const rows=results.filter(r=>r.symbol===symbol)
    const closed=rows.filter(r=>r.issued>=r.at&&r.issued<r.at+1200&&Number.isFinite(r.p)&&r.p>=0&&r.p<=1&&r.p!==.5&&
      positive(r.price)&&positive(r.exitPrice)&&[1,-1].includes(r.outcome)&&Math.sign(r.exitPrice-r.price)===r.outcome)
    return {symbol,n:closed.length,logged:rows.length,up:closed.filter(r=>r.outcome>0).length,
      hits:closed.filter(r=>Math.sign(r.p-.5)===r.outcome).length,trend:closed.filter(r=>r.trend===r.outcome).length,
      last:closed[0]?.at??null}
  })
}
export async function dashboard(env,pair){
  if(!pairs.includes(pair))return null
  const t=now()
  const [quotes,old,stats]=await Promise.all([tickers(),legacy(env.HISTORY).catch(()=>null),ledger(env.HISTORY,pair,t).catch(()=>null)])
  const q=quotes.find(v=>v.pair===pair)
  const selected=await details(q,t)
  return {now:now(),version,pair,quotes,selected,legacy:old,live:stats,history:data[pair].stats}
}
