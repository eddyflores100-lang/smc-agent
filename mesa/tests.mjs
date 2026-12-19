import {strict as assert} from 'node:assert'
import {forecast} from './model.mjs'
import {broker} from './broker.mjs'

const now=Math.floor(Date.now()/3600000)*3600
const bars=Array.from({length:300},(_,i)=>({time:now-(300-i)*3600,close:1.06+0.0001*i}))
const m=forecast(bars,now)
assert.equal(m.stats.count,96)
assert.equal(m.estimate.up,36)
assert.deepEqual(forecast([...bars,{time:now,close:3}],now),m)
assert.equal(forecast(bars.slice(0,-2),now).estimate,null)
assert.equal(forecast(bars.filter((_,i)=>i!==298),now).estimate,null)
assert.throws(()=>forecast([]))
const id='101-001-1234567-001', token='x'.repeat(36)
const input={id,token,mode:'live',trade:'44',pips:20}
const trade={id:'44',instrument:'EUR_USD',state:'OPEN',currentUnits:'50',price:'1.09'}
const account={id,trades:[trade],orders:[],currency:'USD',openPositionCount:1,marginAvailable:'1000',NAV:'1000'}
const state={account,lastTransactionID:'15'}
const orders=[]
let calls=0
const mock=async (url,opt)=>{
  calls++
  assert.equal(opt.redirect,'manual')
  assert.equal(opt.headers.Authorization,'Bearer '+token)
  let value=state
  if(url.endsWith('/accounts'))value={accounts:[{id}]}
  if(url.includes('/pricing?'))value={prices:[{instrument:'EUR_USD',tradeable:true,time:new Date().toISOString(),bids:[{price:'1.08990'}],asks:[{price:'1.09000'}]}]}
  if(url.includes('/candles?'))value={instrument:'EUR_USD',candles:bars.map(c=>({time:new Date(c.time*1000).toISOString(),complete:true,mid:{c:c.close}}))}
  if(opt.method==='POST'){
    const {order}=JSON.parse(opt.body)
    orders.push({url,order})
    value={orderCreateTransaction:{id:'45',type:'STOP_LOSS_ORDER'},orderFillTransaction:{id:'46'}}
  }
  return {ok:true,json:async()=>value}
}
const run=(action,patch={})=>broker({...input,action,...patch},mock)
await assert.rejects(run('cycle',{confirm:'PRACTICE-ONCE',pair:'EUR_USD'}))
await assert.rejects(run('account',{id:'../accounts'}))
assert.equal(calls,0)
assert.deepEqual((await run('list')).ids,[id])
assert(!JSON.stringify(await run('account')).includes(token))
const p=await run('preview')
assert.equal(p.level,'1.08790')
await assert.rejects(run('protect',p))
const ok={...p,confirm:'live-STOP-44'}
await assert.rejects(run('protect',{...ok,at:Date.now()-31000}))
await assert.rejects(run('protect',{...ok,level:'0.80000'}))
await assert.rejects(run('protect',{...ok,transaction:'12'}))
trade.stopLossOrder={id:'1'}
await assert.rejects(run('protect',ok))
delete trade.stopLossOrder
assert.equal(orders.length,0)
await run('protect',ok)
assert.deepEqual(orders[0].order,{type:'STOP_LOSS',tradeID:'44',price:p.level,timeInForce:'GTC'})
const practice={mode:'practice',pair:'EUR_USD',confirm:'PRACTICE-ONCE'}
await assert.rejects(run('cycle',practice))
account.trades=[]
account.openPositionCount=0
await run('cycle',practice)
assert.equal(orders.length,2)
assert.equal(orders[1].order.units,'100')
assert.equal(orders[1].order.stopLossOnFill.price,'1.08800')
assert.equal(orders[1].order.takeProfitOnFill.price,'1.09400')
assert(orders[1].url.startsWith('https://api-fxpractice.oanda.com/'))
console.log('OK: forecast, data gaps, live guards, risk protection and practice. Broker mocked.')

import {score,learn,supertrend,recordAll} from './compare.mjs'
import {assets} from './feeds.mjs'
const series=bars.map(b=>({...b,open:b.close,low:b.close-.001,high:b.close+.001}))
const bands=supertrend(series)
assert.equal(bands[8],null)
assert.equal(bands.at(-1).dir,1)
assert.deepEqual(supertrend(series.slice(0,150)),bands.slice(0,150))
const obs={live:true,closed:now,price:100,estimate:{p:.7},trend:{dir:-1},bars:[]}
const first=learn([],obs,now+360,{start:now,probability:.6})
assert.equal(first.length,1)
assert.deepEqual(learn(first,obs,now+361),first)
assert.equal(learn([],obs,now+1800).length,0)
assert.equal(score(first).count,0)
const next={...obs,live:false,bars:[{time:now,close:101}]}
assert.equal(score(learn(first,next,now+3599)).count,0)
const result=score(learn(first,next,now+3600))
assert.equal(result.count,1)
assert.equal(result.extHits,1)
assert.equal(result.smc,1)
assert.equal(result.ref,0)
assert.equal(result.leader,null)
assert.equal(score(Array.from({length:30},()=>({result:1,trend:1,smc:.25}))).leader,'Supertrend')
const db=new Map()
let archived=false
const mockEnv={
  SMC:{fetch:async url=>Response.json({symbol:new URL(url).searchParams.get('symbol'),source:'yahoo',candles:series})},
  HISTORY:{prepare:sql=>({run:async()=>{
    if(sql.includes('INTO prediction_history')){
      assert.ok(sql.includes("json_remove(j.value,'$.result','$.exit')"))
      assert.ok(sql.includes('WHERE prediction_history.outcome IS NULL'))
      archived=true
    }
    return {meta:{changes:0}}
  },bind:(k,val)=>({first:async()=>db.get(k),run:async()=>{
    if(sql.includes('INTO evaluations'))db.set(k,{payload:val})
    return {meta:{changes:1}}
  }})})},
  AI:{run:async()=>{throw Error('Quota')}}
}
const originalFetch=globalThis.fetch
try{
  globalThis.fetch=async()=>{throw Error('Offline')}
  await recordAll(mockEnv)
  assert.equal(db.size,assets.length)
  assert.equal(archived,true)
  const offline=JSON.parse(db.get('BTCUSD').payload)
  assert.equal(offline.provider,'Cálculo local')
  assert.equal(offline.model,'SMC')
  assert.match(offline.note,/Supertrend/)
  assert.equal(offline.rows.length<=1,true)
}finally{globalThis.fetch=originalFetch}
console.log('OK: trend, timestamps, no duplicate forecasts, delayed scoring, D1 and AI fallback')

import {indicators} from './indicators.mjs'
import {generate,decode} from './providers.mjs'
const signals=indicators(series)
assert(Math.abs(signals.rsi.at(-1)-100)<1e-10)
assert(signals.ema20.at(-1)>signals.ema50.at(-1))
assert(signals.upper.at(-1)>signals.lower.at(-1))
assert(Math.abs(signals.atr.at(-1)-.002)<1e-8)
assert.deepEqual(signals.hist.slice(0,120),indicators(series.slice(0,120)).hist)
assert(Math.abs(m.estimate.p-.5)<=Math.abs(m.estimate.raw-.5))
assert(m.stats.coverage<=1&&m.stats.coverage>=0)
const prior=[]
forecast(series,now,a=>prior.push(a))
const later=[]
forecast(series.map((b,i)=>i===299?{...b,close:9}:b),now,a=>later.push(a))
assert.deepEqual(prior.map(a=>a.smc),later.map(a=>a.smc))
const items=[{simbolo:'BTCUSD'}]
const note='El precio sigue una tendencia diferente a la frecuencia histórica.'
const secretEnv={OPENROUTER_API_KEY:'mock-router-key',GROQ_API_KEY:'mock-groq-key',AI:{run:async()=>({response:JSON.stringify({BTCUSD:note})})}}
let providerCalls=0
const fallback=await generate(secretEnv,items,undefined,async(url,o)=>{
  providerCalls++
  assert(!o.body.includes('mock-'))
  assert.equal(o.redirect,'manual')
  if(url.includes('openrouter.ai')){
    const p=JSON.parse(o.body)
    assert(p.models.every(id=>id.endsWith(':free')||id==='openrouter/free'))
    return new Response('{}',{status:429})
  }
  return new Response('{}',{status:403})
})
assert.equal(providerCalls,2)
assert.equal(fallback.notes.BTCUSD.provider,'Cloudflare')
assert.equal(decode('{"BTCUSD":"Compra ahora sin analizar los riesgos del mercado."}',items).BTCUSD,undefined)
assert.equal(decode('malformed',items).BTCUSD,undefined)
console.log('OK: chart indicators, leakage guard, forecast shrinkage, AI provider fallback and response filtering')
