import {inputs,target} from '../learn10/features.mjs'
import {quoteOK} from '../features.mjs'
import {features11,lags,train,history} from './models.mjs'
export function label(slot,issued,a,b,known){
  if(slot+2190>known)return 'pending'
  if(!quoteOK(a,slot+300,known)||!quoteOK(b,slot+2100,known)||a.stamp<=issued||Math.abs(b.stamp-a.stamp-1800)>90)return 'missing'
  return target(a,b)
}
export function refit(day,quotes){
  const m=new Map()
  let prior=-Infinity
  for(const q of quotes){
    if(q.slot>=day||q.slot<day-history-14400)continue
    if(!Number.isSafeInteger(q.slot)||q.slot%300||q.slot<=prior)throw Error('Non-chronological quote grid')
    m.set(q.slot,q);prior=q.slot
  }
  const rows=[]
  for(const [slot] of m){
    if(slot%1800||slot<day-history||slot+2190>=day)continue
    const y=label(slot,slot+90,m.get(slot+300),m.get(slot+2100),day)
    if(typeof y==='string')continue
    const q=Array.from({length:49},(_,i)=>m.get(slot+(i-48)*300))
    const f=inputs(slot,q,slot+90)
    if(!f)continue
    rows.push({slot,y,z:features11(f.x,lags(q))})
  }
  return train(day,rows)
}
