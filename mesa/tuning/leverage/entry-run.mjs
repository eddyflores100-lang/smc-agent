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
  need.add(slot-300);need.add(slot-1800);need.add(slot);for(const t of times)need.add(t)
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
  return {slot:e.slot,action:e.action,n:e.n,score:e.score,ask,bids,signal:tape.get(e.slot),prev5:tape.get(e.slot-300),prev30:tape.get(e.slot-1800),check:tape.get(e.times[0]),later:tape.get(e.times[5]).ask}
})
const check=simulate(paths,'fixed',{...terms,annualRate:0})
assert.equal(check.trades,ref.n)
assert(Math.abs(check.profit-ref.totalBP/10)<1e-6)
import {defaults} from './native.mjs'
import {selected,terms9,modes} from './entry.mjs'
import {priorSubset,priorModes} from './prior.mjs'
import {month} from './month.mjs'
import {benchmarks} from './feedback-evidence.mjs'
function block(data,mode,months){
  const rows=selected(data,mode)
  const run=(rs,stress=false)=>simulate(rs,'2',terms9(mode,stress))
  const regular=run(rows),stress=run(rows,true)
  const returns=rows.map(s=>run([s]).profit)
  const calendar=months.map(m=>run(rows.filter(s=>month(s.slot+2100)===m)).profit)
  const compound=calendar.reduce((a,v)=>a*(1+v/100),100)
  assert(Math.abs(compound-regular.balance)<1e-7)
  const full=calendar.filter((_,i)=>!['2026-10','2026-12'].includes(months[i]))
  const sorted=full.slice().sort((a,b)=>a-b)
  return {n:regular.trades,wins:regular.wins,profit:regular.profit,stress:stress.profit,dd:regular.ddPct,
    noBest:regular.balance/(1+Math.max(0,...returns)/100)-100,worst:Math.min(...full),green:full.filter(x=>x>0).length,
    red:full.filter(x=>x<0).length,median:(sorted[Math.floor(full.length/2)]+sorted[Math.floor((full.length-1)/2)])/2,calendar}
}
const spans=extra?{recent:[22,24]}:{fit:[0,12],later:[12,22],long:[0,22]}
const output={}
for(const [key,[l,h]] of Object.entries(spans)){
  const months=Array.from({length:h-l},(_,i)=>month(Date.UTC(2025,l+i)/1000))
  const data=paths.filter(s=>months.includes(month(s.slot+2100)))
  const group=output[key]={}
  for(const mode of modes){
    const metrics=group[mode]=block(data,mode,months)
    console.log('ENTRY9',key,mode,JSON.stringify(metrics,(_,v)=>typeof v==='number'?+v.toFixed(7):v))
  }
  const prior=output[key+'Prior']={}
  for(const mode of priorModes){
    const metrics=prior[mode]=block(priorSubset(data,mode),'base',months)
    console.log('PRIOR9',key,mode,JSON.stringify(metrics,(_,v)=>typeof v==='number'?+v.toFixed(7):v))
  }
  assert.equal(prior.rise5.n+prior.flat5.n,prior.base.n)
  assert.equal(prior.rise30.n+prior.flat30.n,prior.base.n)
  assert.equal(group.confirm.n+group.dip.n,group.base.n)
  assert.equal(group.base.n,group.delay.n)
}
const prior=benchmarks[name].base
const baseline=(output.long??output.recent).base
assert.equal(baseline.n,prior.n)
assert(Math.abs(baseline.profit-prior.net)<1e-6)
assert(Math.abs(baseline.dd-prior.dd)<1e-6)
writeFileSync('out.json',JSON.stringify(output,null,2))
