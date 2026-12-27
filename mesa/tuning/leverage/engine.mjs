// V6: simulated long-only equity, no network, account or order interface.
export const terms=Object.freeze({initial:1000,marginRate:.05,closeRatio:.5,costBP:1,annualRate:.08})
export const policies=['fixed','1','2','3','5','10','20','adaptive']
export function multiplier(signal,previous){
  // Only information available when the signal was issued. No future prices here.
  if(signal.action==='skip')return 0
  if(previous&&previous.end+90>=signal.slot)return 0
  if(previous?.losses>=2)return .5
  if(previous?.losses||signal.action!=='take'||!Number.isFinite(signal.score))return 1
  if(signal.n>=20&&signal.score>=4)return 3
  if(signal.n>=12&&signal.score>=2)return 2
  return 1
}
export function simulate(signals,policy,params=terms){
  if(!policies.includes(policy))throw Error('Invalid policy')
  const {initial,marginRate,closeRatio,costBP,annualRate}=params
  if(![initial,marginRate,closeRatio,costBP,annualRate].every(Number.isFinite)||initial<=0||
     marginRate<=0||marginRate>1||closeRatio<=0||closeRatio>1||costBP<0||annualRate<0)throw Error('Invalid terms')
  let balance=initial,peak=initial,dd=0,ddPct=0,worst=0,maxMargin=0,minFree=Infinity,minLevel=Infinity
  let trades=0,wins=0,forced=0,denied=0,paused=0,fees=0,finance=0,turnover=0,previous=null,prior=-Infinity
  const sizes={}
  for(const s of signals){
    if(!Number.isSafeInteger(s.slot)||s.slot<prior+1800||!['take','warmup','skip'].includes(s.action))throw Error('Unordered or overlapping signals')
    prior=s.slot
    if(s.action==='skip')continue
    const m=policy==='adaptive'?multiplier(s,previous):policy==='fixed'?1:Number(policy)
    if(!m){paused++;continue}
    const exposure=policy==='fixed'?initial:balance*m
    const required=exposure*marginRate
    if(balance<=0||required>balance+1e-8){denied++;continue}
    if(!Number.isFinite(s.ask)||s.ask<=0||!Array.isArray(s.bids)||![31,7].includes(s.bids.length)||
      !s.bids.every(p=>Number.isFinite(p)&&p>0)||s.bids[0]>=s.ask)throw Error('Incomplete or invalid quote path')
    const fee=exposure*costBP/10000
    let equity=balance,charge=0,minutes=0
    for(let i=0;i<s.bids.length;i++){
      minutes=i*30/(s.bids.length-1)
      charge=exposure*annualRate*minutes/(365*1440)
      equity=balance+exposure*(s.bids[i]/s.ask-1)-fee-charge
      peak=Math.max(peak,equity)
      dd=Math.max(dd,peak-equity)
      ddPct=Math.max(ddPct,100*(peak-equity)/peak)
      minFree=Math.min(minFree,equity-required)
      minLevel=Math.min(minLevel,100*equity/required)
      if(equity<=required*closeRatio){forced++;break}
    }
    const pnl=equity-balance
    previous={end:s.slot+300+minutes*60,losses:pnl<0?(previous?.losses??0)+1:0}
    balance=equity
    trades++;wins+=Number(pnl>0)
    maxMargin=Math.max(maxMargin,required)
    worst=Math.min(worst,pnl)
    fees+=fee;finance+=charge;turnover+=exposure
    sizes[m]=(sizes[m]??0)+1
  }
  return {policy,trades,wins,forced,denied,paused,balance,profit:balance-initial,dd,ddPct,worst,maxMargin,
    minFree:trades?minFree:null,minLevel:trades?minLevel:null,fees,finance,turnover,sizes}
}
export const compare=(signals,params=terms)=>policies.map(p=>simulate(signals,p,params))
