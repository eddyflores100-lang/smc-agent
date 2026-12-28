// V9 paper evaluation. The decision uses only the signal and its first subsequent quote.
// A confirmation observed at minute 5 can only lead to a purchase at minute 10.
import {defaults} from './native.mjs'
import {simulate} from './engine.mjs'
export const modes=['base','delay','confirm','dip','quiet','cost']
export function decide(q,v,mode){
  if(!modes.includes(mode))throw Error('Unknown entry mode')
  if(mode==='base'||mode==='delay')return true
  if(![q,v].every(p=>p&&Number.isFinite(p.ask)&&Number.isFinite(p.bid)&&p.ask>p.bid&&p.bid>0))throw Error('Invalid quotes')
  const move=(v.ask+v.bid)/(q.ask+q.bid)-1
  if(mode==='confirm')return move>0
  if(mode==='dip')return move<=0
  if(mode==='quiet')return Math.abs(move)<=.0005+1e-12
  return (v.ask-v.bid)/(v.ask+v.bid)<=(q.ask-q.bid)/(q.ask+q.bid)+1e-12
}
export function selected(paths,mode){
  const rows=[]
  for(const s of paths){
    if(s.action==='skip'||!decide(s.signal,s.check,mode))continue
    if(mode==='base'){rows.push(s);continue}
    const offset=(s.bids.length-1)/6
    if(![1,5].includes(offset))throw Error('Incomplete path')
    rows.push({slot:s.slot,action:s.action,ask:s.later,bids:s.bids.slice(offset)})
  }
  return rows
}
export const terms9=(mode,stress=false)=>({...defaults,duration:mode==='base'?30:25,
  costBP:stress?2:1,annualRate:stress ? .16 : .08})
export const assess=(paths,mode,stress=false)=>simulate(selected(paths,mode),'2',terms9(mode,stress))

// Select once from 2025 only. Never replace the reference automatically.
export function nominate(fit){
  const b=fit.base
  return modes.filter(k=>k!=='base'&&fit[k].n>=.40*b.n&&fit[k].green>=b.green&&
      fit[k].profit>b.profit&&fit[k].stress>0&&fit[k].noBest>0&&fit[k].dd<=b.dd)
    .sort((a,c)=>fit[c].green-fit[a].green||fit[c].stress-fit[a].stress)[0]??null
}
export function screen(groups){
  const candidate=nominate(groups.fit)
  const passes=g=>candidate!==null&&g[candidate].profit>Math.max(0,g.base.profit)&&g[candidate].stress>0&&
    g[candidate].dd<=g.base.dd&&g[candidate].green>=g.base.green
  return {candidate,later:passes(groups.later),recent:passes(groups.recent)}
}
