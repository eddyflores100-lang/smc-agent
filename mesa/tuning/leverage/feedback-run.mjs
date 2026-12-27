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
import {defaults} from './native.mjs'
import {calendar} from './month.mjs'
import {feedback} from './feedback.mjs'
const output={}
for(const mode of ['base','daily','learn','win','loss']){
  function calc(params){
    const kept=mode==='base'?paths:mode==='daily'?paths.filter((s,i)=>!i||Math.floor(paths[i-1].slot/86400)!==Math.floor(s.slot/86400)):feedback(paths,[],params,mode).kept
    const a=calendar(kept,extra?'2026-11':'2025-01',extra?'2026-12':'2026-10','base',params)
    const full=a.rows.slice(0,-1)
    const returns=kept.map(s=>simulate([s],'2',params).profit)
    const best=Math.max(0,...returns)/100
    return {net:a.balance-100,dd:a.dd,wins:a.wins,n:a.trades,positive:full.filter(m=>m.net>0).length,withoutBest:a.balance/(1+best)-100,
      worst:Math.min(...full.map(m=>m.pct)),factor:returns.filter(v=>v>0).reduce((s,v)=>s+v,0)/-returns.filter(v=>v<0).reduce((s,v)=>s+v,0)}
  }
  const a=calc(defaults),b=calc({...defaults,costBP:2,annualRate:.16})
  const r=output[mode]={...a,stress:b.net,greenStress:b.positive}
  console.log('FEEDBACK',name,mode,JSON.stringify(r,(_,v)=>typeof v==='number'?+v.toFixed(6):v))
}
writeFileSync('out.json',JSON.stringify(output,null,2))
