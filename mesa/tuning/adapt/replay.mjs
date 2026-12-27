import {readFileSync,writeFileSync,createReadStream} from 'node:fs'
import {createInterface} from 'node:readline'
import assert from 'node:assert/strict'
import {decision,summary} from '../profit/buy.mjs'
import {session} from '../followup/session.mjs'
import {config,from,predict} from './model.mjs'
const [file,range,dest]=process.argv.slice(2)
const utc=(y,m=1,d=1)=>Date.UTC(y,m-1,d)/1000
const sep=utc(2026,10,20),nov=utc(2026,11),last=utc(2026,12,19)
const [start,end]={long:[utc(2025),sep],stress:[utc(2025),sep],swiss:[0,Infinity],extension:[sep,last]}[range]
const rows=[]
for await(const line of createInterface({input:createReadStream(file)})){
  const [slot,h,,,,,bp,,...x]=line.split(',').map(v=>v===''?null:Number(v))
  if(h!==30||slot<start||slot+2190>=end)continue
  assert(!rows.length||slot>rows.at(-1).slot)
  const vote=session(slot,x)
  assert(vote)
  if(decision(vote,x)==='keep')rows.push({slot,bp})
}
assert(rows.length)
const seed=range==='extension'?JSON.parse(readFileSync(new URL('./seed.json',import.meta.url),'utf8')):[]
assert(seed.every(r=>r.slot+2190<sep))
if(range==='long')writeFileSync(dest+'-seed.json',JSON.stringify(rows.filter(r=>r.slot>=from(sep)))+'\n')
function replay(rs,cost,init){
  const history=[...init],items=[]
  for(const r of rs){
    const p=predict(history,r.slot,cost)
    items.push({...r,...p,net:Number.isFinite(r.bp)?r.bp-cost:null})
    history.push(r)
  }
  return items
}
function report(items){
  const metrics=list=>{
    const {stressBP,...r}=summary(list.map(z=>z.net))
    return r
  }
  const kept=items.filter(r=>r.action!=='skip'),no=items.filter(r=>r.action==='skip')
  return {baseline:metrics(items),adaptive:metrics(kept),skipped:metrics(no),
    warmup:items.filter(r=>r.action==='warmup').length}
}
const result={config}
for(const cost of [1,0,2]){
  const v=replay(rows,cost,seed)
  const x=range==='extension'?v.filter(r=>r.slot>=nov):v
  const s={total:report(x)}
  if(range==='extension'){
    s.october=report(v.filter(r=>r.slot+2190<nov))
    s.cold=report(replay(rows.filter(r=>r.slot>=nov),cost,[]))
  }else if(range!=='swiss'){
    for(const y of [2025,2026])s[y]=report(x.filter(r=>r.slot>=utc(y)&&r.slot<utc(y+1)))
  }
  result[cost]=s
  if(cost===1)writeFileSync(dest+'.csv','slot,n,band,action,net\n'+v.map(r=>[r.slot,r.n,r.band,r.action,r.net].join(',')).join('\n')+'\n')
  console.log('ADAPT',cost,JSON.stringify(s))
}
writeFileSync(dest+'.json',JSON.stringify(result,null,2)+'\n')
