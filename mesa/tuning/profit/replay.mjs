import {decision,summary} from './buy.mjs'
import {session} from '../followup/session.mjs'
import {writeFileSync,createReadStream} from 'node:fs'
import {createInterface} from 'node:readline'
import assert from 'node:assert/strict'
const [file,region,dest]=process.argv.slice(2)
const utc=(year,month=1,day=1)=>Date.UTC(year,month-1,day)/1000
const [start,end]={long:[utc(2024),Infinity],extension:[utc(2026,11),utc(2026,12,19)],swiss:[0,Infinity]}[region]
const rows=[]
for await(const line of createInterface({input:createReadStream(file)})){
  const [t,h,,,,,bp,,...x]=line.split(',').map(v=>v===''?null:Number(v))
  if(h!==30||t<start||t+2190>=end)continue
  assert(!rows.length||t>rows.at(-1).t)
  const vote=session(t,x)
  assert(vote)
  const key=decision(vote,x)
  assert.equal(key!==null,vote.selected&&vote.side===1)
  rows.push({t,key,bp,move:x[36],spread:x[60]})
}
assert(rows.length)
const score=a=>summary(a.map(r=>r.bp))
function evaluate(all){
  const buys=all.filter(r=>r.key)
  const kept=buys.filter(r=>r.key==='keep')
  const rejected=buys.filter(r=>r.key!=='keep')
  const before=score(buys),after=score(kept)
  const groups=Object.fromEntries(['drop','wide','both'].map(k=>[k,score(buys.filter(r=>r.key===k))]))
  return {eligible:all.length,before,after,skipped:score(rejected),groups}
}
const results={}
if(region==='long'){
  for(const year of [2024,2025,2026])results[year]=evaluate(rows.filter(r=>r.t>=utc(year)&&r.t+2190<utc(year+1)))
  const held=rows.filter(r=>r.t>=utc(2025))
  results.total=evaluate(held)
  writeFileSync(dest+'.csv','slot,move,spread,decision,bp\n'+held.filter(r=>r.key)
     .map(r=>[r.t,r.move,r.spread,r.key,r.bp].join(',')).join('\n')+'\n')
}else results.total=evaluate(rows)
writeFileSync(dest+'.json',JSON.stringify(results,null,2)+'\n')
console.log('BUYREPORT',JSON.stringify(results.total))
