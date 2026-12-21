import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {pairs,probability,hour,vector} from './flow-features.mjs'
import {quote,series,balance,sample,result,dashboard,ledger,legacy} from './flow-market.mjs'
import info from './flow-data.mjs'
import {DatabaseSync} from 'node:sqlite'
const refs=JSON.parse(readFileSync(new URL('./flow/reference.json',import.meta.url)))
assert.equal(pairs.length,6)
for(const k of pairs){
  const [x,p]=refs[k],v=info[k]
  assert.ok(Math.abs(probability(x,v.model)-p)<1e-11)
  assert.deepEqual(v.missing,[])
  assert.equal(v.stats.total.n,v.stats.weekend.n+v.stats.weekday.n)
  assert.equal(v.stats.total.hits,v.stats.weekend.hits+v.stats.weekday.hits)
  assert.ok(v.stats.december.n<=v.stats.december.hours)
  for(const period of ['total','weekend','december']){
    const {hours,peers}=v.stats[period]
    assert.equal(hours,peers.hours)
    assert.ok(peers.n<=hours&&peers.n>=peers.hits&&peers.n>=peers.alone)
    assert.ok(Math.abs(peers.hits-peers.alone)<=peers.changed)
  }
}
for(const [k,expected] of [['total',[4196,2246,2247]],['weekend',[1014,549,549]],['december',[295,150,150]]]){
  assert.deepEqual(['n','hits','alone'].map(s=>pairs.reduce((n,pair)=>n+info[pair].stats[k].peers[s],0)),expected)
}
const db=new DatabaseSync(':memory:')
db.exec(readFileSync(new URL('./schema.sql',import.meta.url),'utf8'))
const d1={prepare:sql=>({first:()=>db.prepare(sql).get(),bind:(...params)=>({all:()=>({results:db.prepare(sql).all(...params)})})})}
assert.equal(await dashboard({},'FAKE'),null)
assert.equal((await legacy(d1)).length,5)
const t=Date.parse('2026-12-19T23:00:00Z')/1000
const raw={symbol:pairs[0],bidPrice:100,askPrice:101,lastPrice:100,openPrice:100,quoteVolume:10,count:10,closeTime:t*1000,openTime:(t-86400)*1000}
const q=quote(raw,t)
for(const bad of [{bidPrice:101},{count:0},{lastPrice:0},{symbol:'ETHBTC'},{closeTime:(t+5)*1000}])assert.throws(()=>quote({...raw,...bad},t))
assert.throws(()=>quote(raw,t+120))
const bids=Array.from({length:10},(_,i)=>[100-i,2])
const asks=Array.from({length:10},(_,i)=>[101+i,1])
const book={bids,asks,lastUpdateId:1}
assert.ok(balance(book,t,q,t).share>.5)
assert.throws(()=>balance({...book,bids:[bids[0],...bids]},t,q,t))
assert.throws(()=>balance(book,t-100,q,t))
function candle(i,unit=1000){
  const from=t+i*3600
  return [from*unit,100,102,98,101,10,(from+3600)*unit-1,1010,12,6,606]
}
assert.deepEqual(hour(candle(-1)),hour(candle(-1,1e6)))
assert.equal(hour([...candle(-1).slice(0,10),1120]),null)
const tape=Array.from({length:26},(_,i)=>candle(i-25))
const cut=series(tape,pairs[0],t)
assert.equal(cut.flow,.6)
assert.deepEqual(cut,series(tape.slice(0,-1),pairs[0],t))
assert.throws(()=>series(tape.filter((_,i)=>i!==10),pairs[0],t))
assert.equal(vector(tape.slice(1,10).map(hour)),null)
assert.equal(sample(q,cut,t,t+91),null)
const add=db.prepare('INSERT INTO flow_ticks VALUES (?,?,?,?,?,?,?,?)')
add.run(...sample(q,{...cut,side:1},t,t+5))
assert.equal((await ledger(d1,pairs[0],t+3600)).recent[0].outcome,'pending')
assert.equal((await ledger(d1,pairs[0],t+3690)).missing,1)
add.run(...sample({...q,stamp:t+3600,bid:102,ask:103},{},t+3600,t+3603))
const live=await ledger(d1,pairs[0],t+3605)
assert.equal(live.hits,1)
assert.equal(live.above,1)
assert.equal(live.n,1)
assert.equal(result({...live.recent[1],side:0},t+4000),'pass')
assert.equal(result({...live.recent[1],endAsk:101,endBid:100},t+4000),'flat')
db.close()
console.log('Six frozen models match Python. Streams, time, settlement and accounting verified.')

import {usdBars,trades} from './flow-market.mjs'
import handler from './worker.mjs'
const final=Date.parse('2026-12-20T00:00:00Z')/1000
const hourly=Array.from({length:145},(_,j)=>[final+(j-144)*3600,1,1,1,100+(j%3),100,2,10])
const onlyClosed=usdBars(hourly,final,false,true)
assert.equal(onlyClosed.end,final)
assert.equal(onlyClosed.volume,4800)
assert.equal(onlyClosed.bars.at(-1)[0],final)
assert.equal(onlyClosed.bars.length,25)
assert.equal(onlyClosed.p,undefined)
assert.ok(onlyClosed.recentAudit.hours<=96)
assert.ok(Number.isFinite(usdBars(hourly,final,true,false).p))
assert.throws(()=>usdBars(hourly.filter((_,i)=>i!==142),final))
assert.throws(()=>trades([[100,2,final-3601,'b']],final))
const pulse=trades([[100,2,final-20,'s'],[100,1,final-10,'b'],[100,1,final,'b']],final)
assert.equal(pulse.flow,.5)
assert.equal(pulse.trades,3)
assert.equal(balance({bids,asks},t,null,t,false).ask,101)
const alt=sample({...q,venue:'Kraken'},cut,t,t+7)
assert.equal(alt[0],'kraken-usd-1')
assert.equal(alt[1],'XBTUSD')
for(const [file,mime] of [['mercados','text/html'],['markets.js','application/javascript'],['markets.css','text/css']]){
  const res=await handler.fetch(new Request('https://smc.utalabs.tech/mesa/spot/'+file),{})
  assert.equal(res.status,200);assert.ok(res.headers.get('Content-Type').startsWith(mime))
  assert.ok((await res.text()).length>2000)
}
const bad=await handler.fetch(new Request('https://smc.utalabs.tech/mesa/spot/pulso?par=GOLD'),{})
assert.equal(bad.status,400)
console.log('Kraken own-currency, recent execution sample and live route guards verified.')

import {challengers} from './flow-market.mjs'
const compared=challengers([{at:t,p:.6,trend:1,outcome:1,context:.5,neural:.6,created:t-3},
  {at:t,p:.4,trend:1,outcome:1,context:.6,neural:.7,created:t+5}])
assert.deepEqual(compared.context,{n:1,hits:1,base:0,up:1,disagreements:1})
assert.equal(compared.neural.n,1)
assert.equal(compared.trend.n,2)
assert.equal(compared.bayes.n,0)

import {futuresSnapshot,orderFlowTest,perpetualSnapshot} from './flow-market.mjs'
const rates={result:'success',serverTime:new Date(t*1000).toISOString(),tickers:[
  {symbol:'PF_XBTUSD',markPrice:100,indexPrice:100,openInterest:10,fundingRate:-.01,suspended:false},
  {symbol:'PF_ETHUSD',markPrice:100,indexPrice:100,openInterest:10,fundingRate:1,suspended:true}]}
assert.deepEqual(Object.keys(futuresSnapshot(rates,t)),['BTCUSDT'])
assert.equal(futuresSnapshot(rates,t).BTCUSDT.funding,-1)
assert.deepEqual(futuresSnapshot(rates,t+181),{})
const single={...rates,tickers:undefined,ticker:rates.tickers[0]}
assert.deepEqual(futuresSnapshot(single,t),futuresSnapshot(rates,t))
for(const partial of [{symbol:'PF_XBTUSDT'},{suspended:true},{openInterest:-1},{indexPrice:90},{markPrice:NaN}]){
  assert.deepEqual(futuresSnapshot({...single,ticker:{...single.ticker,...partial}},t),{})
}
assert.deepEqual(futuresSnapshot(null,t),{})
const source=[{universe:[{name:'BTC'}]},[{markPx:'100.01',oraclePx:'100',openInterest:'1.53',funding:'-0.0005'}]]
const f=perpetualSnapshot(source,t,t).BTCUSDT
assert.equal(f.currency,'USDT')
assert.equal(f.funding,-1)
assert.deepEqual(perpetualSnapshot(source,t,t+91),{})
assert.deepEqual(perpetualSnapshot([{universe:[{name:'BTC',isDelisted:true}]},source[1]],t,t),{})
assert.deepEqual(perpetualSnapshot([source[0],[]],t,t),{})
for(const patch of [{openInterest:''},{oraclePx:'0'},{markPx:'10'}]){
  assert.deepEqual(perpetualSnapshot([source[0],[{...source[1][0],...patch}]],t,t),{})
}
const snapshot={trades:20,last:t-30,book:{stamp:t,share:.55},flow:.55,cash:100}
assert.equal(orderFlowTest(snapshot,t,t+5),1)
assert.equal(orderFlowTest({...snapshot,flow:.45},t,t+5),0)
assert.equal(orderFlowTest({...snapshot,book:{stamp:t,share:.45},flow:.45},t,t+5),-1)
assert.equal(orderFlowTest({...snapshot,last:t-130},t,t+5),null)
assert.equal(orderFlowTest({...snapshot,trades:19},t,t+5),null)
assert.equal(orderFlowTest(snapshot,t,t+91),null)
assert.equal(orderFlowTest(snapshot,t+300,t+301),null)

import {exportFlow,marketScan,progress} from './flow-market.mjs'
const liveDB=new DatabaseSync(':memory:')
liveDB.exec(readFileSync(new URL('./schema.sql',import.meta.url),'utf8'))
const link={prepare:sql=>({bind:(...values)=>({all:()=>({results:liveDB.prepare(sql).all(...values)})})})}
const write=liveDB.prepare('INSERT INTO flow_ticks VALUES(?,?,?,?,?,?,?,?)')
const origin={...q,venue:'Kraken'}
write.run(...sample(origin,{...snapshot,end:t,p:.6,side:1,futures:f},t,t+4))
write.run(...sample({...origin,stamp:t+3600,bid:102,ask:103},{},t+3600,t+3605))
// The decision book is intentionally higher than the entry and the intermediate
// hour points down from the decision. Only the post-decision pair can settle it.
write.run(...sample({...origin,stamp:t+300,bid:94,ask:95},{futures:{...f,stamp:t+300,openInterest:f.openInterest*2}},t+300,t+304))
write.run(...sample({...origin,stamp:t+3900,bid:97,ask:98},{},t+3900,t+3905))
assert.equal((await ledger(link,'BTCUSDT',t+3904,'Kraken')).n,0)
const lines=(await exportFlow(link,null,t+3910)).trim().split('\r\n')
assert.equal(lines.length,5)
assert.ok(lines.every(line=>line.split(',').length===35))
assert.equal(lines.at(-1).split(',')[14],'')
assert.ok(lines.at(-1).includes(',Hyperliquid,100.01,100,-0.0005,kraken_5_65_v2,'))
assert.equal(lines.at(-1).split(',')[24],'0.6')
assert.equal(lines.at(-1).split(',')[0],'BTCUSD')
assert.ok(lines.at(-1).endsWith(',94,95'))
assert.ok(lines.at(-1).includes('sube,acierto,sube,acierto'))
assert.equal((await exportFlow(link,'ETH',t+3910)).trim().split('\r\n').length,1)
assert.equal(await exportFlow(link,'=BAD',t),null)
const c=await ledger(link,'BTCUSDT',t+3910,'Kraken')
assert.equal(c.flowTest.hits,1)
assert.equal(c.flowTest.above,1)
assert.equal(c.flowTest.progress.goal,false)
assert.equal(c.progress.constant,1)
assert.equal(c.recent[1].stamp,t+300)
assert.equal(c.recent[1].closeStamp,t+3900)
assert.equal(c.recent[1].outcome,'hit')
assert.equal(c.recent[1].inputStamp,t)
assert.equal(c.protocol,2)
const previous=sample({...origin,stamp:t-3600},{...snapshot,p:.7,end:t-3600,side:1},t-3600,t-3598)
previous[7]=JSON.stringify({...JSON.parse(previous[7]),flowVersion:1,flowSide:1})
write.run(...previous)
const mixed=await ledger(link,'BTCUSDT',t+3910,'Kraken')
assert.equal(mixed.excluded,1)
assert.equal(mixed.n,1)
assert.equal(mixed.flowTest.hours,2)
assert.equal(mixed.flowTest.n,1)
assert.match(await exportFlow(link,'BTC',t+3910),/serie_anterior/)
const audit=Array.from({length:100},(_,i)=>({slot:t-i*86400,side:i%2?-1:1,bid:100,ask:101,
  endBid:i%2?98:102,endAsk:i%2?99:103,outcome:i<77?'hit':'miss'}))
assert.equal(progress(audit).goal,true)
assert.equal(progress(audit.map((r,i)=>i===76?{...r,outcome:'miss'}:r)).goal,false)
assert.equal(progress([...audit,{side:1,outcome:'missing'}]).goal,false)
assert.equal(progress(audit.map(r=>({...r,endBid:103,endAsk:104}))).goal,false)
const overview=await marketScan(link,t+3610)
assert.equal(overview.slot,t+3600)
assert.equal(overview.model.pending,1)
assert.equal(overview.flow.n,0)
const after=await marketScan(link,t+3910)
assert.equal(after.model.hits,1)
assert.equal(after.flow.above,1)
assert.equal(after.flow.hours,2)
assert.equal(overview.assets.length,6)
assert.equal(overview.assets[0].hour,205/201-1)
assert.equal(overview.assets[0].short,null)
assert.deepEqual(overview.assets[1],{symbol:'ETH'})
assert.equal((await marketScan(link,t+3603)).model.pending,1)
assert.equal((await marketScan(link,t+4510)).slot,null)
write.run(...sample({...origin,stamp:t+2700,bid:97,ask:98},{},t+2700,t+2710))
assert.equal((await marketScan(link,t+3610)).assets[0].short,205/195-1)
assert.equal((await marketScan(link,t+86401)).model.n,0)

assert.equal((await marketScan(link,t+310)).assets[0].interest5,1)
write.run(...sample({...origin,stamp:t+600},{futures:{...f,stamp:t+600,venue:'Kraken'}},t+600,t+604))
assert.equal((await marketScan(link,t+610)).assets[0].interest5,null)
liveDB.close()

import {contractBars} from './flow-market.mjs'
const bucket=i=>({s:'xyz:XYZ100',t:(t-300*i)*1000,T:(t-300*i)*1000+299999,i:'5m',n:3,v:'1',l:'1',h:'100',o:'50',c:String(100-i)})
const complete=Array.from({length:14},(_,i)=>bucket(i))
const track=contractBars(complete,'xyz:XYZ100',t)
assert.equal(track.last,t)
assert.equal(track.close,99)
assert.equal(track.n,3)
assert.equal(track.trades,36)
assert.equal(track.hour,99/87-1)
assert.equal(track.short,99/96-1)
assert.equal(contractBars(complete.slice(2),'xyz:XYZ100',t).hour,null)
assert.equal(contractBars(complete.slice(0,13),'xyz:XYZ100',t).hour,null)
assert.equal(contractBars([{...bucket(1),n:0}],'xyz:XYZ100',t).last,null)
assert.throws(()=>contractBars(complete,'xyz:TSLA',t))
assert.throws(()=>contractBars([...complete,bucket(1)],'xyz:XYZ100',t))

import studies from './flow-studies.mjs'
import {delayedResult} from './window.mjs'
const evalRow={slot:t,issued:t+45,stamp:t+344,bid:100,ask:101,closeStamp:t+3945,endBid:102,endAsk:103,side:1}
assert.equal(delayedResult(evalRow,t+3990),'hit')
for(const change of [{issued:t+91},{stamp:t+44},{closeStamp:t+3600},{stamp:t+229,closeStamp:t+3975},
                     {bid:null},{endAsk:NaN},{bid:101},{closeStamp:undefined}]){
  assert.equal(delayedResult({...evalRow,...change},t+4000),'missing')
}
assert.equal(delayedResult({...evalRow,stamp:null},t+389),'pending')
assert.equal(delayedResult({...evalRow,stamp:null},t+390),'missing')
assert.equal(delayedResult({...evalRow,side:-1},t+3944),'pending')
assert.equal(delayedResult({...evalRow,side:-1},t+3946),'miss')
assert.equal(delayedResult({...evalRow,endBid:100,endAsk:101},t+3946),'flat')
assert.equal(delayedResult({...evalRow,side:0},t+3946),'pass')
for(const [k,sets] of Object.entries(studies.temporal.ALL)){
  for(const [name,totals] of Object.entries(sets)){
    assert.deepEqual(totals,totals.map((v,i)=>pairs.reduce((n,key)=>n+studies.temporal[key][k][name][i],0)))
    for(const key of pairs){
      const [n,h,b,m]=studies.temporal[key][k][name]
      assert.ok(Math.max(h,b,m)<=n&&Math.abs(h-b)<=m)
    }
  }
}
console.log('Verified separate legacy observations, +5/+65 snapshots, missing prices, CSV and temporal studies.')
