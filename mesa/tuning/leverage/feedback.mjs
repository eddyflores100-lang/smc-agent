import {simulate} from './engine.mjs'
import {defaults} from './native.mjs'
const day=t=>Math.floor(t/86400)
// One core position per UTC day. All additional signals remain observable, even when skipped.
export function gate(slot,prior,mode='learn'){
  if(!Number.isSafeInteger(slot))throw Error('Invalid decision time')
  const earlier=prior.filter(v=>v.slot<slot)
  if(!earlier.some(v=>day(v.slot)===day(slot)))return {slot,take:true,why:'first'}
  const mature=earlier.filter(v=>v.slot+2190<slot&&Number.isFinite(v.net))
  const today=mature.filter(v=>day(v.slot)===day(slot))
  if(mode==='win'||mode==='loss'){
    const take=!!today.length&&(mode==='win'?today.at(-1).net>0:today.at(-1).net<0)
    return {slot,take,why:today.length?mode:'pending'}
  }
  if(mode!=='learn')throw Error('Unknown strategy')
  const sample=mature.filter(v=>v.extra&&v.slot>=slot-90*86400)
  const n=sample.length
  const score=n?sample.reduce((a,v)=>a+Math.max(-20,Math.min(20,v.net)),0)/n:null
  return {slot,take:n>=5&&score>0,why:n<5?'warmup':score>0?'favorable':'weak',n,score}
}
export function feedback(paths,waiting=[],params=defaults,mode='learn'){
  const seen=[],kept=[],plans=[],reasons={}
  let previous=-Infinity
  for(const s of [...paths,...waiting]){
    if(s.slot<previous+1800)throw Error('Invalid sequence')
    previous=s.slot
    if(s.action==='skip')continue
    const p=gate(s.slot,seen,mode)
    reasons[p.why]=(reasons[p.why]??0)+1
    const done=!!s.bids
    if(!done)plans.push(p)
    else if(p.take)kept.push(s)
    const net=done?(s.bids.at(-1)/s.ask-1)*10000-params.costBP-params.annualRate*10000/17520:null
    if(done&&!Number.isFinite(net))throw Error('Missing exit')
    seen.push({slot:s.slot,extra:p.why!=='first',net})
  }
  const account=simulate(kept,'2',params)
  return {account,kept,plans,reasons}
}
