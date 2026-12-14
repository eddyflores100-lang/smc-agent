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
