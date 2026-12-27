import {session} from './session.mjs'
import {readFileSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {createInterface} from 'node:readline'
import {createReadStream} from 'node:fs'
import {review} from '../inference.mjs'
import risk from '../risk.mjs'
const [file,dest,region,parity]=process.argv.slice(2)
const targets=parity?new Map(readFileSync(parity,'utf8').trim().split('\n').slice(1).map(s=>s.split(',').map(Number))):null
const dates={long:[Date.UTC(2025,0,1)/1000,Infinity],extension:[Date.UTC(2026,10,1)/1000,Date.UTC(2026,11,19)/1000],swiss:[0,Infinity]}
const [start,end]=dates[region]
const output=['slot,h,old,prev,raw,selected,strong,dir,target,long,short']
let passed=0
for await(const line of createInterface({input:createReadStream(file)})){
  const [t,h,p,,ret,dir,long,short,...x]=line.split(',').map(v=>v===''?null:Number(v))
  if(t<start||t+(h+5)*60+90>=end)continue
  if(h===30){
    const r=session(t,x)
    if(targets){
      assert(Math.abs(targets.get(t)-r.raw)<1e-11)
      targets.delete(t)
      passed++
    }
    output.push([t,h,r.prior.side,+r.prior.selected,r.raw,+r.selected,+r.strong,dir,
      ret==null?null:Math.abs(ret)<=.5?0:Math.sign(ret),long,short].join(','))
  }else{
    const r=review(risk,x,p)
    output.push([t,h,r.side,+r.selected,r.edge,+r.selected,+r.selected,dir,dir,long,short].join(','))
  }
}
if(targets)assert.equal(targets.size,0)
writeFileSync(dest,output.join('\n')+'\n')
console.log(region,'observations',output.length-1,'parity checks',passed)
