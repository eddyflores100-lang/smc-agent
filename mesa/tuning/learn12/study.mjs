import {createReadStream,readFileSync,writeFileSync} from 'node:fs'
import {createInterface} from 'node:readline'
import assert from 'node:assert/strict'
import {describe,decide} from './engine.mjs'
import {observe,summary} from './score.mjs'
import {forecast,residual,memory} from '../learn10/predict.mjs'
import {research} from '../learn10/evidence.mjs'
import weights from '../learn10/weights.mjs'
const utc=(y,m=1,d=1)=>Date.UTC(y,m-1,d)/1000
const m=JSON.parse(readFileSync('fit12.json'))
const rows=[],history=[],prior=[],lost=[]
const asQuote=([bid,ask])=>({bid,ask})
let prev=0
for await(const line of createInterface({input:createReadStream('examples.jsonl')})){
  const {t,x,past,future,path,y}=JSON.parse(line)
  if(t<utc(2025))continue
  assert(t>prev);prev=t
  const f=forecast(t,x,prior)
  prior.push(residual(t,f,y))
  if(prior.length>memory+2)prior.shift()
  const ctx=describe(t,past.map(asQuote),x)
  const p=decide(t,ctx,m,history)
  assert(!p.last||p.last+2190<t)
  const grid=future.filter((_,i)=>i%5===0)
  if(grid.includes(null)){lost.push(t);continue}
  const minutes=future.includes(null)?null:future.map(asQuote)
  const row=observe(t,p,y,f.up.online,!!path&&f.win.online>=weights.win.p25,grid.map(asQuote),minutes)
  assert(Math.abs(row.buy.fixed-y.net)<1e-7)
  history.push(row.lesson)
  if(history.length>362)history.shift()
  rows.push(row)
}
const log=(name,v)=>console.log('REPORT12',name,JSON.stringify(v,(_,x)=>typeof x==='number'?+x.toFixed(9):x))
const result={}
for(const [id,a,b] of [['year25',utc(2025),utc(2026)],['year26',utc(2026),utc(2026,10,20)],
  ['long',utc(2025),utc(2026,10,20)],['recent',utc(2026,11),utc(2026,12,19)],
  ['december',utc(2026,12,19),utc(2026,12,28)]]){
  const slice=rows.filter(v=>v.slot>=a&&v.slot<b)
  const data=summary(slice)
  data.lost=lost.filter(t=>t>=a&&t<b).length
  const {groups,...basic}=data
  log(id,basic);log(id+'_sessions',groups)
  if(!data.lost&&research[id+'_up']){
    const ref=research[id+'_up'].online
    assert.equal(ref.n,data.ref.n);assert.equal(ref.hits,data.ref.hits)
    assert(Math.abs(ref.brier-data.ref.brier)<1e-7)
  }
  if(!data.lost&&research[id+'_trades']){
    const account=research[id+'_trades'].probability
    assert.equal(account.n,data.fixed.n);assert(Math.abs(account.profit-data.fixed.profit)<1e-7)
  }
  result[id]=data
}
writeFileSync('out12.json',JSON.stringify(result))
