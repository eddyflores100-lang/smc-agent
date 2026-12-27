import {createReadStream,writeFileSync} from 'node:fs'
import {createInterface} from 'node:readline'
import assert from 'node:assert/strict'
import {observe,train,signal} from './model.mjs'
import {calendar,month} from '../leverage/month.mjs'
import {defaults} from '../leverage/native.mjs'
const utc=(y,m=1,d=1)=>Date.UTC(y,m-1,d)/1000
const tape=new Map(),history=[]
let last=-Infinity,next
for await(const line of createInterface({input:createReadStream('minute.csv')})){
  const [t,bid,ask]=line.split(',').map(Number)
  assert(t>last);last=t
  tape.set(t,{bid,ask})
  next??=Math.ceil(t/1800)*1800
  while(next+2100<=t){
  const s=next
  next+=1800
  const x=observe(s,tape.get(s),tape.get(s-1800))
  if(x){
    const a=tape.get(s+300)
    const bids=Array.from({length:31},(_,i)=>tape.get(s+300+60*i)?.bid)
    const ok=a&&bids.every(Number.isFinite)
    history.push({...x,action:'take',ask:a?.ask,bids,bp:ok?(bids[30]/a.ask-1)*1e4-1-800/17520:null})
  }
  for(const k of tape.keys()){if(k>=s-1800)break;tape.delete(k)}
  }
}
const full=history.filter(h=>Number.isFinite(h.bp))
const models=[2023,2024,2025,2026].map(y=>train(full,y))
console.log('FITS',JSON.stringify(models))
const model=s=>models[new Date(s*1000).getUTCFullYear()-2023]
const blocks={early:[utc(2023),utc(2025)],long:[utc(2025),utc(2026,10,20)],extension:[utc(2026,11),utc(2026,12,19)]}
const output={models}
for(const [name,[from,to]] of Object.entries(blocks)){
  output[name]={}
  for(const rule of ['clock','positive','pullback','stable']){
    const selected=history.filter(h=>h.slot>=from&&h.slot+2190<to&&signal(model(h.slot),h,rule))
    const paths=selected.filter(h=>Number.isFinite(h.bp))
    const calc=p=>calendar(paths,month(from),month(to-1),'base',p)
    const r=calc(defaults),stress=calc({...defaults,costBP:2,annualRate:.16})
    const months=r.rows.filter(a=>!['2026-10','2026-12'].includes(a.month))
    const z={trades:r.trades,wins:r.wins,missing:selected.length-r.trades,profit:r.balance-100,dd:r.dd,stress:stress.balance-100,
      green:months.filter(a=>a.net>0).length,months:months.length,worst:Math.min(...months.map(m=>m.pct)),
      dropBest:r.balance/(1+Math.max(...paths.map(p=>2*p.bp/10000),0))-100}
    output[name][rule]={...z,rows:r.rows}
    console.log('TEST8',name,rule,JSON.stringify(z,(_,v)=>typeof v==='number'?+v.toFixed(6):v))
  }
}
writeFileSync('out.json',JSON.stringify(output,null,2))
