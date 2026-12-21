// Independent challengers for a delayed XAU/USD measurement. Never place orders.
import {clock,market} from './radar-engine.mjs'

const mean=a=>a.reduce((s,v)=>s+v,0)/a.length
const clip=x=>Math.max(-4,Math.min(4,x))
const probability=(head,inputs)=>{
  if(!head||head.w?.length!==inputs.length||!inputs.every(Number.isFinite))return null
  const logit=inputs.reduce((s,v,i)=>s+head.w[i]*clip((v-head.center[i])/head.scale[i]),head.bias)
  return Number.isFinite(logit)?1/(1+Math.exp(-logit)):null
}

// No news revision or next candle in either agent. Tape sampled at H-240,...,H.
export function researchInputs(slot,tape,spread){
  if(!Number.isSafeInteger(slot)||slot%3600||market(slot)!=='open'||tape?.length!==49||
    !tape.every(v=>Number.isFinite(v)&&v>0)||new Set(tape.slice(-13)).size<7||
    !(spread>0&&spread<=4))return null
  const {hour,day}=clock(slot)
  const steps=tape.slice(1).map((p,i)=>Math.log(p/tape[i])*1e4)
  const motion=n=>Math.log(tape[48]/tape[48-n])*1e4
  const rms=s=>Math.sqrt(mean(s.map(v=>v*v)))
  const vol=Math.max(.01,rms(steps)),recent=steps.slice(-12)
  const speed=rms(recent)/vol
  const moves=[1,3,6,12,24,48].map(n=>motion(n)/(vol*Math.sqrt(n)))
  const trend=motion(48)/steps.map(Math.abs).reduce((a,b)=>a+b)
  const pos=(tape[48]-Math.min(...tape))/(Math.max(...tape)-Math.min(...tape))-.5
  const burst=Math.max(...recent.map(Math.abs))/vol
  const session=hour<3?0:hour<8?1:2
  const proposal=[...moves,trend,pos,mean(recent.map(Math.sign)),Math.log(vol),speed,burst,
    moves[0]*speed,moves[3]*Math.abs(trend),Math.sin(hour*Math.PI/12),Math.cos(hour*Math.PI/12),day,
    ...Array.from({length:16},(_,i)=>+(i===hour)),...moves.map(x=>x*+(session===2))]
  const risk=[Math.log(vol),speed,burst,spread/vol,Math.abs(trend),Math.abs(pos),+(session===0),+(session===2)]
  return {proposal,risk,tilt:[moves[0],moves[3],moves[5]]}
}

// A separate fit on subsequent years tests which proposals failed. A low score
// abstains. It never reverses a call after seeing its settlement.
export function challengeInputs(inputs,p,technical){
  if(!inputs||!Number.isFinite(p)||!Number.isFinite(technical)||technical<0||technical>1)return null
  const side=p>=.5?1:-1
  return [Math.abs(p-.5),side*(technical-.5),Math.abs(p-technical),...inputs.risk,...inputs.tilt.map(v=>side*v)]
}
export function reviewCall(model,x,technical){
  if(!x||model?.version!=='xau-review-1'||!(model.cut>0&&model.cut<1))return null
  const p=probability(model.proposal,x.proposal)
  const fields=challengeInputs(x,p,technical)
  if(!fields)return null
  const score=probability(model.reviewer,fields)
  if(score==null)return null
  const direction=p>=.5?1:-1
  const opponent=technical===.5?0:Math.sign(technical-.5)
  return {version:model.version,direction,opponent,p,score,accepted:score>=model.cut,
    conflict:opponent!==0&&opponent!==direction}
}
