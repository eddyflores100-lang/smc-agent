// Calendar of realized paper results in UTC. The capital carries across month boundaries.
import {simulate} from './engine.mjs'
import {defaults} from './native.mjs'
export const month=t=>new Date(t*1000).toISOString().slice(0,7)
export function calendar(paths,first,last,rule='base',params=defaults){
  if(!['base','lock','brake','short','tight','daily','cool','trail','relative'].includes(rule))throw Error('Unknown rule')
  const rows=[],selected=[]
  let next=Date.parse(first+'-01T00:00:00Z')
  if(!Number.isFinite(next)||first>last||!/^\d{4}-(0[1-9]|1[012])$/.test(last))throw Error('Invalid range')
  while(month(next/1000)<=last){
    rows.push({month:month(next/1000),net:0,trades:0,wins:0})
    const date=new Date(next)
    next=date.setUTCMonth(date.getUTCMonth()+1)
  }
  const ledger=new Map(rows.map(r=>[r.month,r]))
  let balance=params.initial,prior=-Infinity
  const closed=[],spreads=[]
  for(const s of paths){
    if(!Number.isSafeInteger(s.slot)||s.slot<prior+1800)throw Error('Invalid order')
    prior=s.slot
    if(s.action==='skip'||balance<=0)continue
    if(rule==='tight'&&(s.ask/s.bids[0]-1)*10000>1)continue
    if(rule==='daily'&&closed.at(-1)?.day===Math.floor(s.slot/86400))continue
    if(rule==='cool'&&closed.some(h=>h.day===Math.floor(s.slot/86400)&&h.end+90<s.slot&&h.after<h.before))continue
    if(rule==='relative'){
      const spread=s.ask/s.bids[0]-1
      const previous=spreads.slice(-20).sort((a,b)=>a-b)
      spreads.push(spread)
      if(previous.length===20&&spread>(previous[9]+previous[10])/2)continue
    }
    if(rule==='lock'||rule==='brake'||rule==='trail'){
      const key=month(s.slot)
      const known=closed.filter(h=>h.month===key&&h.end+90<s.slot)
      const ret=known.length?known.at(-1).after/known[0].before-1:0
      const high=known.length?Math.max(...known.map(h=>h.after/known[0].before-1)):0
      if(rule==='trail'?high>=.01&&ret<=high/2:rule==='lock'?ret>=.01:ret<=-.01)continue
    }
    const short=rule==='short'
    // Project the first 15 minutes to a normalized 30-min grid, with half the financing rate.
    const p=short?{...s,bids:s.bids.map((_,i)=>s.bids[Math.floor(i/2)])}:s
    const end=s.slot+(short?1200:2100)
    const r=simulate([p],'2',{...params,initial:balance,annualRate:params.annualRate*(short ? .5 : 1)})
    if(r.forced||r.denied)throw Error('Unexpected margin event in calendar')
    const row=ledger.get(month(end))
    if(!row)throw Error('Close outside calendar')
    row.net+=r.profit;row.trades++;row.wins+=r.wins
    closed.push({day:Math.floor(s.slot/86400),month:row.month,end,before:balance,after:r.balance})
    balance=r.balance
    selected.push(p)
  }
  let open=params.initial
  for(const r of rows){
    r.pct=100*r.net/open
    open+=r.net
    r.balance=open
  }
  const all=simulate(selected,'2',{...params,annualRate:params.annualRate*(rule==='short' ? .5 : 1)})
  if(Math.abs(balance-all.balance)>1e-7)throw Error('Calendar mismatch')
  return {rule,rows,balance,dd:all.ddPct,trades:all.trades,wins:all.wins}
}

// A rolling account may begin mid-month. No zeroes are inferred before the first observed close.
export function monthlyLive(paths,blocked=false){
  if(blocked||!paths.length)return []
  const first=month(paths[0].slot+2100),last=month(paths.at(-1).slot+2100)
  return calendar(paths,first,last).rows.filter(r=>r.trades)
}

// Secondary paper account only. Even a pending first signal occupies the UTC day.
export function dailyTrial(paths,waiting,blocked=false){
  if(blocked)return null
  const days=new Set()
  function first(s){
    const day=Math.floor(s.slot/86400)
    if(days.has(day)||s.action==='skip')return false
    days.add(day)
    return true
  }
  const kept=paths.filter(first)
  const account=simulate(kept,'2',defaults)
  const plans=account.balance>0?waiting.filter(first).map(s=>s.slot):[]
  return {account,plans,monthly:monthlyLive(kept,account.forced>0)}
}
