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
