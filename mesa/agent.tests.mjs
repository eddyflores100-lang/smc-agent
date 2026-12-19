import {strict as assert} from 'node:assert'
import {forecast} from './model.mjs'
import {track,adaptive,contextAgent} from './agents.mjs'
import {bookData} from './feeds.mjs'
import {learn,retryNotes} from './compare.mjs'
const stamp=1800000000
const series=Array.from({length:300},(_,i)=>({time:stamp-(300-i)*3600,close:100+Math.sin(i/4)+i*.001}))
const before=[],after=[]
const m=forecast(series,stamp,r=>before.push(r))
forecast(series.map((b,i)=>i===299?{...b,close:1000}:b),stamp,r=>after.push(r))
assert.deepEqual(before.map(r=>r.candidate),after.map(r=>r.candidate))
assert.equal(m.experiment.count,m.stats.count)
const data=Array.from({length:60},(_,i)=>({v:3,at:stamp-(60-i)*3600,recorded:stamp-(60-i)*3600+360,
  result:1,trend:-1,smc:.4,base:.4,candidate:.6,votes:[.4,.6,.4,.5,.6,.5]}))
function test(rows){
  const obs=forecast(series,stamp)
  adaptive(obs,rows)
  assert(Math.abs(obs.estimate.agents.reduce((a,b)=>a+b.share,0)-1)<1e-8)
  return obs
}
assert.equal(test(data.slice(0,59)).duel.active,false)
assert.equal(test(data).duel.active,true)
assert.equal(test(data.map(r=>({...r,result:-1}))).duel.active,false)
assert.equal(test(data.map(r=>({...r,recorded:r.at+1500}))).duel.count,0)
assert.equal(test(data).estimate.candidate,test([...data,{...data[0],at:stamp,recorded:stamp+5}]).estimate.candidate)
const score=track([...data,...[.5,null].map(smc=>({...data[0],smc})),{...data[0],result:0},{...data[0],result:undefined}])
assert.equal(score.count,60)
assert.equal(score.excluded,3)
assert.equal(score.pending,1)
assert.equal(score.ref,0)
assert.equal(score.hits,0)
const b={...m,bars:[],live:true,trend:{dir:1}}
const saved=learn(data,b,stamp+400)
assert.equal(saved.at(-1).candidate,b.estimate.p)
assert.equal(saved.at(-1).v,3)
assert.equal(saved.at(-1).votes.length,6)
const asks=Array.from({length:10},(_,i)=>[101+i,1])
const bids=Array.from({length:10},(_,i)=>[100-i,2])
assert(Math.abs(bookData({asks,bids}).imbalance-1/3)<1e-10)
assert.throws(()=>bookData({asks,bids:[]}))
assert.throws(()=>bookData({asks,bids:asks}))

const observed=[]
for(let i=0;i<26;i++){
  const at=stamp+i*3600
  const row={at,v:3,base:.59,trend:1,price:100,recorded:at+360}
  observed.push(row)
  const item={symbol:'BTCUSD',snapshot:{rows:observed},obs:{closed:at,live:true}}
  const peers=['EURUSD','GBPUSD'].map(symbol=>({symbol,obs:{closed:at,live:true,bars:[{time:at-7200,close:1},{time:at-3600,close:1.1}]}}))
  contextAgent(item,[item,...peers],[1,2].map(()=>({date:new Date((at+300)*1000).toISOString(),mid:100,imbalance:.5})))
  assert.equal(row.context.n,i)
  assert.equal(row.context.breadth,1)
  assert.equal(row.context.depth,.5)
  if(i<24)assert.equal(row.context.p,null)
  else assert(row.context.p>.5)
  row.result=1
}
assert.equal(observed.at(-1).context.hits,1)
assert.equal(test(data.map(r=>({...r,trend:1}))).duel.active,false)

let claims=0
const retryEnv={OPENROUTER_API_KEY:'mock',HISTORY:{prepare:()=>({bind:()=>({run:async()=>{claims++;return {meta:{changes:0}}}})})}}
const failed={started:stamp*1000,status:'statistical',details:'{}'}
await retryNotes(retryEnv,failed.started+89000,failed)
await retryNotes(retryEnv,failed.started+92000,{...failed,details:'{"retry":"pending"}'})
await retryNotes(retryEnv,failed.started+92000,{...failed,details:'{"attempts":[{"provider":"OpenRouter","status":429}]}'})
await retryNotes(retryEnv,failed.started+92000,{...failed,status:'ok'})
assert.equal(claims,0)
await retryNotes(retryEnv,failed.started+92000,failed)
assert.equal(claims,1)

import {reservedNotes,localReading} from './providers.mjs'
const slots=new Set()
const cap={OPENROUTER_API_KEY:'mock',HISTORY:{prepare:()=>({bind:k=>({run:async()=>{
  const changes=Number(!slots.has(k))
  slots.add(k)
  return {meta:{changes}}
}})})}}
let calls=0
const gen=ms=>reservedNotes(cap,[{simbolo:'BTCUSD'}],ms,async (url,options)=>{
  calls++
  assert.equal(url,'https://openrouter.ai/api/v1/chat/completions')
  const payload=JSON.parse(options.body)
  assert.equal(payload.model,'openrouter/free')
  assert.equal(payload.max_tokens,1200)
  return Response.json({usage:{prompt_tokens:93,completion_tokens:40},choices:[]})
})
const savedNotes=await Promise.all([gen(1000),gen(2000),gen(3000)])
assert.equal(calls,1)
assert.equal(savedNotes.flatMap(r=>r.attempts)[0].output,40)
await gen(3600000)
assert.equal(calls,2)
assert.match(localReading({estimate:{p:.45},trend:{dir:1}}).note,/difiere/)
assert.match(localReading({trend:{dir:-1}}).note,/Faltan/)
assert.equal((await reservedNotes({OPENROUTER_API_KEY:'mock'},[{}],0)).attempts.length,0)
