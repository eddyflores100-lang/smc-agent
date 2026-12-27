import {createInterface} from 'node:readline'
import {createReadStream,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {session} from '../followup/session.mjs'
import {decision,summary} from '../profit/buy.mjs'
import {rules,risk,guard} from './risk.mjs'
const [file,range,dest]=process.argv.slice(2)
const utc=(y,m=1,d=1)=>Date.UTC(y,m-1,d)/1000
const [start,end]={long:[utc(2025),Infinity],extension:[utc(2026,11),utc(2026,12,19)],swiss:[0,Infinity]}[range]
const buys=[]
for await(const line of createInterface({input:createReadStream(file)})){
  const [slot,h,,,,,bp,,...x]=line.split(',').map(v=>v===''?null:Number(v))
  if(h!==30||slot<start||slot+2190>=end)continue
  const vote=session(slot,x)
  assert(vote)
  const key=decision(vote,x)
  if(key)buys.push({slot,key,bp,spreadBP:Math.exp(x[61])})
}
assert(buys.length)
const retained=buys.filter(r=>r.key==='keep')
function test(cost){
  const hist=[]
  const decisions=retained.map(r=>{
    const action=guard(risk(hist,r.slot,cost),r.spreadBP)
    if(action==='take')hist.push(r)
    return {...r,action}
  })
  function score(list){
    const group=a=>{const {stressBP,...s}=summary(a.map(r=>Number.isFinite(r.bp)?r.bp-cost:r.bp));return s}
    const stats={baseline:group(list),guarded:group(list.filter(r=>r.action==='take')),
      blocked:group(list.filter(r=>r.action!=='take'))}
    for(const key of ['pending','missing','drawdown','streak','spread'])stats[key]=list.filter(r=>r.action===key).length
    return stats
  }
  const result={costBP:cost,total:score(decisions)}
  if(range==='long')for(const y of [2025,2026])result[y]=score(decisions.filter(r=>r.slot>=utc(y)&&r.slot<utc(y+1)))
  return result
}
const out={rules,reviewed:buys.length,filters:Object.fromEntries(['drop','wide','both','keep'].map(k=>[k,buys.filter(r=>r.key===k).length])),
  standard:test(rules.costBP),spreadOnly:test(0),doubleCost:test(2)}
writeFileSync(dest+'.json',JSON.stringify(out,null,2)+'\n')
console.log('GUARD',JSON.stringify(out))
