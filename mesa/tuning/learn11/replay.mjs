// Private replay. Inputs are verified raw spot quotes and actual contemporaneous V10 forecasts.
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {inputs} from '../learn10/features.mjs'
import {refit,label} from './training.mjs'
import {features11,epoch,lags,candidates} from './models.mjs'
import {judge,compare} from './gate.mjs'
const tape=readFileSync(process.argv[2],'utf8').trim().split('\n').map(v=>JSON.parse(v))
const source=JSON.parse(readFileSync(process.argv[3],'utf8'))
const m=new Map(tape.map(v=>[v.slot,v])),data=[],fits=[]
let model
for(const r of source){
  if(!r.payload)continue
  const t=r.slot,q=Array.from({length:49},(_,i)=>m.get(t+(i-48)*300))
  if(model?.day!==epoch(t)){
    const start=performance.now()
    model=refit(epoch(t),tape)
    console.error('Daily fit',model.n,Math.round(performance.now()-start),'ms')
    fits.push({day:model.day,n:model.n,last:model.last})
  }
  const x=inputs(t,q,r.issued).x,z=features11(x,lags(q))
  const p=candidates(t,model,z,JSON.parse(r.payload))
  const g=judge(t,p,data)
  p.control=g.choice
  const y=label(t,r.issued,m.get(t+300),m.get(t+2100),tape.at(-1).received)
  if(typeof y==='string')continue
  data.push({slot:t,p,y,mode:z.regime,leader:g.up.leader})
}
const results={fits}
for(const key of ['up','win']){
  const scores=results[key]={}
  for(const id of ['v10','regime','ar','neural','blend','control'])scores[id]=compare(data,key,id)
}
results.active=compare(data.filter(v=>v.leader),'up','control')
for(const k of ['bear','bull','range'])results[k]=compare(data.filter(v=>v.mode===k),'up','control')
console.log(JSON.stringify(results))
