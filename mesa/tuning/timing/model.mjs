// Annual decision, fixed for the entire evaluation year. No access to future returns.
import {marketOpen} from '../../paper30.mjs'
export const zones=['America/New_York','Europe/London','UTC']
const clocks=zones.map(timeZone=>new Intl.DateTimeFormat('en-GB',{timeZone,hour:'2-digit',hourCycle:'h23'}))
export const bins=t=>clocks.map(c=>Number(c.format(t*1000))*2+t/1800%2)
export function observe(slot,q,prior){
  if(!Number.isSafeInteger(slot)||slot%1800||!marketOpen(slot)||!marketOpen(slot+1800))return null
  if(![q,prior].every(x=>x&&Number.isFinite(x.ask)&&Number.isFinite(x.bid)&&x.ask>x.bid&&x.bid>0))return null
  const spread=20000*(q.ask-q.bid)/(q.ask+q.bid)
  const move=10000*((q.ask+q.bid)/(prior.ask+prior.bid)-1)
  if(spread>4||Math.abs(move)>200)return null
  return {slot,bins:bins(slot),spread,move}
}
const mean=a=>a.reduce((s,x)=>s+x,0)/a.length
export function train(history,year){
  const start=Date.UTC(year-3,0,1)/1000,cut=Date.UTC(year,0,1)/1000
  const cells=Array.from({length:144},()=>[[],[],[]])
  let last=-Infinity
  for(const h of history){
    if(h.slot<start||h.slot+2190>=cut)continue
    if(h.slot<=last||!Number.isFinite(h.bp))throw Error('Training order or return')
    last=h.slot
    const i=new Date(h.slot*1000).getUTCFullYear()-year+3
    h.bins.forEach((b,z)=>cells[48*z+b][i].push(Math.max(-25,Math.min(25,h.bp))))
  }
  const ranks=[]
  for(let id=0;id<cells.length;id++){
    const years=cells[id]
    if(years.some(a=>a.length<140))continue
    const avg=years.map(mean)
    ranks.push({zone:Math.floor(id/48),bin:id%48,score:.5*mean(avg)+.5*Math.min(...avg),avg,n:years.flat().length})
  }
  if(!ranks.length)throw Error('Too few training periods')
  ranks.sort((a,b)=>b.score-a.score||a.zone-b.zone||a.bin-b.bin)
  return {year,cut,last,...ranks[0]}
}
export function signal(model,o,rule='clock'){
  if(!o||o.slot<model.cut||o.slot>=Date.UTC(model.year+1,0,1)/1000||o.bins[model.zone]!==model.bin)return false
  if(rule==='clock')return true
  if(rule==='positive')return o.move>=0
  if(rule==='pullback')return o.move<0
  if(rule==='stable')return model.score>0
  throw Error('Unknown timing rule')
}
