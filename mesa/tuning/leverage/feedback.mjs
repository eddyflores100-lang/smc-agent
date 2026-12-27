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

import {monthlyLive,month} from './month.mjs'
export const launch=Date.UTC(2026,11,28)/1000
export function evaluation(base,trial){
  if(trial.changed<5||![base,trial].every(v=>v.trades>=30&&v.active>=3))return 'collecting'
  return trial.profit>0&&trial.profit>base.profit&&trial.green>base.green&&
    trial.dd<=base.dd&&trial.stress>0&&trial.stress>=base.stress?'review':'hold'
}
export function shadowTrials(paths,waiting,start,at,blocked=false){
  const from=Math.max(launch,start)
  const info={version:'xau-feedback-8',from,at,mode:'paper'}
  if(blocked)return {...info,state:'missing',accounts:null}
  if(at<launch)return {...info,state:'scheduled',accounts:null}
  const complete=paths.filter(s=>s.slot>=from),pending=waiting.filter(s=>s.slot>=from)
  const accounts={}
  const costly={...defaults,costBP:2,annualRate:.16}
  const first=month(from-1)===month(from)?month(from):''
  for(const rule of ['base','learn','loss']){
    const chosen=rule==='base'?{kept:complete,plans:pending.map(s=>({slot:s.slot,take:true,why:'base'})),
      account:simulate(complete,'2',defaults)}:feedback(complete,pending,defaults,rule)
    const a=chosen.account
    if(a.forced||a.denied)return {...info,state:'halted',accounts:null}
    const stress=rule==='base'?simulate(complete,'2',costly):feedback(complete,[],costly,rule).account
    if(stress.forced||stress.denied)return {...info,state:'halted',accounts:null}
    const rows=monthlyLive(chosen.kept)
    const full=rows.filter(r=>r.month!==first&&r.month<month(at-2190))
    accounts[rule]={trades:a.trades,profit:a.profit,dd:a.ddPct,wins:a.wins,mean:a.trades?a.profit/a.trades:null,
      stress:stress.profit,monthly:rows,green:full.filter(r=>r.pct>0).length,active:full.length,
      changed:complete.length-a.trades,plans:chosen.plans}
  }
  for(const k of ['learn','loss']){
    const v=accounts[k]
    v.test=evaluation(accounts.base,v)
  }
  return {...info,state:complete.length?'tracking':'waiting',accounts}
}
