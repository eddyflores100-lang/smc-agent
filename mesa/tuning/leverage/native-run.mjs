import {readFileSync,writeFileSync,createReadStream} from 'node:fs'
import {createInterface} from 'node:readline'
import assert from 'node:assert/strict'
import {terms,simulate} from './engine.mjs'
import {predict} from '../adapt/model.mjs'
const name=process.argv[2],extra=name==='extension'
const ref=JSON.parse(readFileSync(new URL('../adapt/'+name+'.json',import.meta.url)))['1'].total.adaptive
const history=extra?JSON.parse(readFileSync(new URL('../adapt/seed.json',import.meta.url))):[]
const entries=[],need=new Set()
for(const line of readFileSync('model.csv','utf8').trim().split('\n').slice(1)){
  const [ts,n,b,a,r]=line.split(','),slot=+ts
  assert(r!==''&&Number.isFinite(+r))
  const v=predict(history,slot)
  assert.equal(v.action,a);assert.equal(v.n,+n);assert.equal(v.band,+b)
  history.push({slot,bp:+r+1})
  if(extra&&slot<Date.UTC(2026,10,1)/1000||a==='skip')continue
  const times=Array.from({length:31},(_,i)=>slot+300+i*60)
  for(const t of times)need.add(t)
  entries.push({slot,...v,times,net:+r})
}
const tape=new Map()
for await(const line of createInterface({input:createReadStream('minute.csv')})){
  const [t,bid,ask]=line.split(',').map(Number)
  if(need.has(t))tape.set(t,{bid,ask})
}
const paths=entries.map(e=>{
  const ask=tape.get(e.times[0]).ask,bids=e.times.map(t=>tape.get(t)?.bid)
  assert(Math.abs((bids.at(-1)/ask-1)*10000-1-e.net)<1e-7)
  return {slot:e.slot,action:e.action,n:e.n,score:e.score,ask,bids}
})
const check=simulate(paths,'fixed',{...terms,annualRate:0})
assert.equal(check.trades,ref.n)
assert(Math.abs(check.profit-ref.totalBP/10)<1e-6)
// Counterfactual stress only. A single adverse jump on the worst observed bid.
let worst=Infinity,at=-1,minute=-1
paths.forEach(({ask,bids},i)=>bids.forEach((b,k)=>{
  if(k>0&&b/ask<worst){worst=b/ask;at=i;minute=k}
}))
const gap=structuredClone(paths)
gap[at].bids[minute]*=.995
import {defaults,replay} from './native.mjs'
function group(tape,params=defaults){
  const v7=replay(tape,params).result,control=replay(tape,params,true).result
  assert.equal(v7.trades,ref.n)
  assert.deepEqual(v7.exits,control.exits)
  return [v7,control,...['1','2','5','10','20'].map(k=>simulate(tape,k,params))]
}
const output={standard:group(paths),expensive:group(paths,{...defaults,costBP:2,annualRate:.16}),gap:group(gap)}
for(const [k,rows] of Object.entries(output))for(const r of rows)console.log('NATIVE',name,k,JSON.stringify(r))
writeFileSync('out.json',JSON.stringify(output,null,2)+'\n')
import {historical} from './evidence.mjs'
import {experiments} from './native-evidence.mjs'
import {paperAccount} from './native.mjs'
for(const [k,rows] of Object.entries(output)){
  for(const r of rows.slice(2)){
    const b=historical[name][k].find(v=>v.policy===r.policy)
    for(const f of ['profit','balance','worst','dd','fees','finance','minFree','maxMargin'])
      assert(Math.abs(b[f]/10-r[f])<1e-6)
    for(const f of ['ddPct','trades','wins','forced','denied'])assert(Math.abs(b[f]-r[f])<1e-6)
  }
  assert.deepEqual(JSON.parse(JSON.stringify(rows.slice(0,2),(_,v)=>typeof v==='number'?+v.toFixed(8):v)),experiments[name][k])
}
assert.deepEqual(paperAccount(paths).account,output.standard.find(v=>v.policy==='2'))
console.log('Verified V7 account, historical controls and experimental exits',name)
