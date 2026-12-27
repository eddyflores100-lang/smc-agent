import {readFileSync,writeFileSync,createReadStream} from 'node:fs'
import {createInterface} from 'node:readline'
import assert from 'node:assert/strict'
import {terms,compare,simulate} from './engine.mjs'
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
const output={name,check,standard:compare(paths),expensive:compare(paths,{...terms,costBP:2,annualRate:.16}),gap:compare(gap)}
for(const [k,group] of Object.entries(output)){
  if(Array.isArray(group))for(const r of group)console.log('V6',name,k,JSON.stringify(r))
}
writeFileSync('out.json',JSON.stringify(output,null,2)+'\n')
