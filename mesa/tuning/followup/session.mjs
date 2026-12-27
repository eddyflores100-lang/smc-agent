import model from './model.mjs'
import {estimate} from '../inference.mjs'
import weights from '../weights.mjs'
const clocks=['UTC','America/New_York','Europe/London'].map(timeZone=>
  new Intl.DateTimeFormat('en-GB',{timeZone,hour:'2-digit',hourCycle:'h23'}))
export function session(t,x,prior){
  if(!Number.isSafeInteger(t)||t%1800||x?.length!==95||!x.every(Number.isFinite))return null
  const a=[]
  for(const clock of clocks){
    const bin=2*Number(clock.format(t*1000))+t/1800%2
    for(let i=0;i<48;i++)a.push(+(i===bin))
  }
  a.push(...x.slice(29))
  if(a.length!==model.w.length)return null
  const raw=a.reduce((s,v,j)=>s+model.w[j]*Math.min(4,Math.max(-4,(v-model.center[j])/model.scale[j])),model.intercept)
  const before=prior??estimate(weights[30],x)
  if(!before||!Number.isFinite(raw))return null
  const side=Math.sign(raw)
  const strong=Math.abs(raw)>=model.cut
  return {raw,side,strong,selected:strong&&side!==0&&side===before.side,prior:before}
}
