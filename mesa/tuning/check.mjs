import {readFileSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import risk from './risk.mjs'
import {estimate,review} from './inference.mjs'
import models from './weights.mjs'
import delayed from './lag.mjs'

const [source,folder,action]=process.argv.slice(2)
const read=file=>readFileSync(file,'utf8').trimEnd().split('\n')
const byTime={}
const totals={}
for(const [key,model] of Object.entries({...models,Lag:delayed,Risk:risk})){
  totals[key]=0
  const path=folder+'/test'+key+'.csv'
  const data=new Map()
  if(action==='parity'){
    const [header,...lines]=read(path)
    const names=header.split(',')
    for(const line of lines){
      const row=Object.fromEntries(line.split(',').map((v,i)=>[names[i],v]))
      data.set(+row.slot,row)
    }
  }
  byTime[key]={model,data,out:[],path}
}
for(const line of read(source)){
  const [slot,h,refP,refSide,ret,delay,longBP,shortBP,...x]=line.split(',').map(x=>x===''?null:Number(x))
  if(action==='parity'&&slot<1735689600)continue
  for(const [key,{model,data,out}] of Object.entries(byTime)){
    if(model.minutes!==h)continue
    const r=(key==='Risk'?review:estimate)(model,x,refP)
    assert(r)
    totals[key]++
    if(action==='parity'){
      const v=data.get(slot)
      assert(v&&Math.abs(r.p-Number(v.prob))<1e-11&&Math.abs(r.flat-Number(v.flat))<1e-11)
      assert.equal(r.side,Number(v.side))
      assert.equal(r.selected,v.selected==='True')
      data.delete(slot)
    }else{
      const y=r.lag?delay:ret==null?null:Math.abs(ret)<=(h===30?.5:1e-8)?0:Math.sign(ret)
      out.push([slot,h,refP,refSide,ret,delay,longBP,shortBP,y,slot+60*(h+r.lag),r.p,r.flat,r.side,r.edge,r.selected].join(','))
    }
  }
}
for(const {data,path,out} of Object.values(byTime)){
  if(action==='parity')assert.equal(data.size,0)
  else writeFileSync(path,'slot,minutes,refP,refSide,ret,delay,longBP,shortBP,y,end,prob,flat,side,edge,selected\n'+out.join('\n')+'\n')
}
console.log(action,totals)
