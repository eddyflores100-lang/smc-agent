// V5 only reranks v3 eligible longs. A skip is still observable at +35.
import {clock} from '../../radar-engine.mjs'
export const config=Object.freeze({days:90,min:8,cap:20,cut:-2,cost:1})
export const group=t=>Math.floor(clock(t).hour/6)
export const from=t=>t-config.days*86400
export function learn(history,t,cost=config.cost){
  const bins=Array.from({length:4},(_,i)=>({band:i,n:0,wins:0,sum:0,totalBP:0}))
  const seen=new Set()
  for(const {slot,bp} of history){
    if(!Number.isSafeInteger(slot)||slot%1800||slot<from(t)||slot+2190>=t||!Number.isFinite(bp))continue
    if(seen.has(slot))throw Error('Duplicate prior slot')
    seen.add(slot)
    const b=bins[group(slot)],net=bp-cost
    b.n++
    b.wins+=Number(net>0)
    b.totalBP+=net
    b.sum+=Math.max(-config.cap,Math.min(config.cap,net))
  }
  return bins.map(({sum,...b})=>{
    const score=b.n?sum/b.n:null
    const action=b.n<config.min?'warmup':score<config.cut?'skip':'take'
    return {...b,score,action}
  })
}
export function predict(history,t,cost=config.cost){
  return learn(history,t,cost)[group(t)]
}
