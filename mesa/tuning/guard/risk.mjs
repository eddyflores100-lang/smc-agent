// Simulation only. All returns are fixed-notional bp, after bid/ask.
export const rules=Object.freeze({window:604800,rest:86400,losses:3,limitBP:100,costBP:1,maxSpreadBP:2})
export function risk(history,now,cost=rules.costBP){
  let total=0,peak=0,streak=0,lastLoss=null,blocked=null,prior=-Infinity
  for(const {slot,bp} of history){
    if(slot<=prior||!Number.isSafeInteger(slot)||slot>now)throw Error('Invalid history order')
    prior=slot
    const end=slot+2100
    if(end<=now-rules.window)continue
    if(end>now||bp==='pending'){blocked??='pending';continue}
    if(!Number.isFinite(bp)){blocked='missing';continue}
    const net=bp-cost
    total+=net
    peak=Math.max(peak,total)
    if(net<0){streak++;lastLoss=end}
    else streak=0
  }
  const drawdown=peak-total
  const until=streak>=rules.losses&&now<lastLoss+rules.rest?lastLoss+rules.rest:null
  const action=blocked??(drawdown>=rules.limitBP?'drawdown':until?'streak':'take')
  return {action,drawdown,streak,until}
}

export function guard(state,spreadBP){
  if(!Number.isFinite(spreadBP)||spreadBP<=0)return 'missing'
  if(spreadBP>rules.maxSpreadBP)return 'spread'
  return state.action
}
