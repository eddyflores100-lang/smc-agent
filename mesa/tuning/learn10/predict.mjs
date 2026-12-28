// Inference only. The stack and the reduced reference were calibrated on a distinct year.
import model from './weights.mjs'
import {names,basicCount} from './features.mjs'
const clip=(v,a,b)=>Math.max(a,Math.min(b,v))
const sigmoid=z=>1/(1+Math.exp(-z))
function branch(tree,x){
  let i=0
  for(let step=0;step<tree.length;step++){
    const [j,b,l,r]=tree[i]
    if(j<0)return b
    i=Math.fround(x[j])<=b?l:r
  }
  throw Error('Bad tree')
}
function vector(w,v){
  if(w.length!==v.length+1)throw Error('Invalid vector')
  return v.reduce((s,q,i)=>s+q*w[i+1],w[0])
}
function score(m,x,z){
  const dot=(w,count)=>{
    if(w.length!==1+151+count)throw Error('Invalid linear model')
    let v=w[0]+w[1+x[0]]+w[49+x[1]]+w[97+x[2]]+w[145+x[3]]
    for(let i=0;i<count;i++)v+=w[152+i]*z[i]
    return v
  }
  const reduced=dot(m.basic,basicCount-4),all=dot(m.full,z.length)
  const boosted=m.trees.reduce((s,t)=>s+m.lr*branch(t,x),m.bias)
  const basic=sigmoid(vector(m.plain,[reduced]))
  const fixed=sigmoid(vector(m.stack,[reduced,all,boosted]))
  if(![basic,fixed].every(Number.isFinite))throw Error('Invalid probabilities')
  return {basic,fixed}
}
export function frozen(x){
  if(x?.length!==names.length||!Array.from(x).every(Number.isFinite)||
    ![48,48,48,7].every((n,i)=>Number.isInteger(x[i])&&x[i]>=0&&x[i]<n))throw Error('Invalid features')
  const z=model.mu.map((c,j)=>clip((x[j+4]-c)/model.sd[j],-4,4))
  return {up:score(model.up,x,z),win:score(model.win,x,z)}
}
export const memory=360
export const historyDays=21
export function context(x){
  return [Math.log(Math.max(.01,x[9])),x[13],Math.log(Math.max(.001,x[25])),(x[11]-50)/25]
}
// Empirical correction: compare each realized label with the PREVIOUS frozen probability.
// Only past, fully settled outcomes enter the local estimate. The prior limits small samples.
export function forecast(t,x,past){
  if(!Number.isSafeInteger(t)||t%1800||t<=model.lastCal+2190)throw Error('Invalid prediction time')
  const f=frozen(x),now=context(x)
  let mass=0,n=0,last=t,dUp=0,dWin=0
  for(let i=past.length-1;i>=0&&n<memory;i--){
    const h=past[i]
    if(h.slot+2190>=t||h.slot<t-historyDays*86400)continue
    if(!Number.isSafeInteger(h.slot)||h.slot>=last||h.ctx?.length!==4||
       ![...h.ctx,h.errUp,h.errWin].every(Number.isFinite)||Math.max(Math.abs(h.errWin),Math.abs(h.errUp))>1)
      throw Error('Invalid feedback')
    const dist=h.ctx.reduce((s,u,j)=>s+Math.min((u-now[j])**2,9),0)
    const weight=2**(-n/144)*(.25+.75/(1+dist))
    mass+=weight;dUp+=weight*h.errUp;dWin+=weight*h.errWin
    last=h.slot;n++
  }
  for(const [key,delta] of [['up',dUp],['win',dWin]]){
    const correction=n<30?0:clip(delta/(mass+120),-.05,.05)
    f[key].online=clip(f[key].fixed+correction,.01,.99)
  }
  return {...f,n,ctx:now}
}
export function residual(slot,f,y){
  return {slot,ctx:f.ctx,errUp:y.up-f.up.fixed,errWin:y.win-f.win.fixed}
}
export const strategies=['v9','direction','probability','friction','trend','committee']
export function filters(x,f){
  const direction=f.up.online>=model.up.p25,probability=f.win.online>=model.win.p25
  const friction=x[25]<=model.risk75,trend=!(x[16]>model.er75&&x[17]<0)
  return {v9:true,direction,probability,friction,trend,committee:[direction,probability,friction,trend].filter(Boolean).length>=3}
}
