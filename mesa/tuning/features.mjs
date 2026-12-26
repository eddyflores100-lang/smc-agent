// Input grid is oldest first. No target quotes or model outcomes enter this module.
import {clock,market} from '../radar-engine.mjs'
import {marketOpen} from '../paper30.mjs'

const mean=x=>x.reduce((s,v)=>s+v,0)/x.length
const rms=x=>Math.max(.01,Math.sqrt(mean(x.map(v=>v*v))))
const clamp=x=>Math.max(-8,Math.min(8,x))
const mid=q=>(q.bid+q.ask)/2
const spread=q=>1e4*(q.ask-q.bid)/mid(q)
export function quoteOK(q,t,known){
  return q?.slot===t && [q.ask,q.bid,q.stamp,q.received].every(Number.isFinite) &&
    q.bid>0 && q.ask>q.bid && q.ask/q.bid<1.01 && q.stamp>=t-35 && q.stamp<=t+60 &&
    q.received>=t && q.received<=t+75 && q.stamp<=q.received+2 &&
    q.received-q.stamp<=45 && q.received<=known
}
export function eligible(t,horizon){
  if(![30,60].includes(horizon)||!Number.isSafeInteger(t)||t%(60*horizon))return false
  return horizon===60?market(t)==='open':marketOpen(t)&&marketOpen(t+1800)
}
export function features(t,tape,known){
  if(!Number.isSafeInteger(t)||t%1800||!Number.isSafeInteger(known)||known<t||known>t+90||
     tape?.length!==49||!Array.from(tape).every((v,i)=>quoteOK(v,t+(i-48)*300,known)))return null
  const p=tape.map(mid),s=tape.map(spread)
  if(s[48]>4||new Set(p.slice(-13)).size<7)return null
  const {hour,day}=clock(t),half=(t/1800)%2
  const r=p.slice(1).map((v,i)=>Math.log(v/p[i])*1e4)
  const vol=rms(r),fast=rms(r.slice(-12)),latest=rms(r.slice(-3))
  const phase=(hour+half/2)*Math.PI/12
  const x=[Math.sin(phase),Math.cos(phase),Math.sin(2*phase),Math.cos(2*phase),half,
    ...Array.from({length:24},(_,i)=>+(hour===i)),...Array.from({length:7},(_,i)=>+(day===i))]
  const ts=x.length
  for(const n of [1,2,3,6,12,24,48])x.push(Math.log(p[48]/p[48-n])*1e4/(vol*Math.sqrt(n)))
  const moves=x.slice(ts)
  const sign=r.map(Math.sign)
  for(const n of [6,12,48]){
    const sub=p.slice(-n-1),lo=Math.min(...sub),hi=Math.max(...sub)
    const turns=sign.slice(-n).filter((v,i,a)=>i&&v*a[i-1]<0).length
    x.push((p[48]-lo)/Math.max(1e-9,hi-lo)-.5,mean(sign.slice(-n)),turns/(n-1),
      (hi-lo)*1e4/(p[48]*vol*Math.sqrt(n)))
  }
  x.push(Math.log(vol),fast/vol,latest/vol,Math.max(...r.slice(-12).map(Math.abs))/vol,
    s[48]/vol,s[48]/mean(s),Math.log(s[48]),mean(r.slice(-12).map((v,i)=>v*r[35+i]))/(vol*vol))
  const base=x.length
  for(const z of [moves[0],moves[2],moves[4],moves[6]]){
    x.push(z*fast/vol,z*Math.log(vol),z*(s[48]/vol),z*Math.sin(phase),z*Math.cos(phase),
      z*+(hour>=8&&hour<12),z*half,z*Math.abs(z))
  }
  if(!x.every(Number.isFinite)||ts!==36||base!==63)throw Error('feature layout')
  return x.map(clamp)
}
