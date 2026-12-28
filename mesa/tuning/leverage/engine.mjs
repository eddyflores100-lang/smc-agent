// V6: simulated long-only equity, no network, account or order interface.
export const terms=Object.freeze({initial:1000,marginRate:.05,closeRatio:.5,costBP:1,annualRate:.08})
export const policies=['fixed','1','2','3','5','10','20','adaptive','capped']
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
export function budget(s,finished){
  if(s.action==='skip')return 0
  // Same observable reference path for all decisions, even after a simulated forced exit.
  const past=finished.filter(r=>r.end+90<s.slot).slice(-12)
  if(past.length<8)return 1
  const rms=Math.sqrt(past.reduce((a,r)=>a+r.netBP**2,0)/past.length)
  const cap=s.action==='take'&&s.n>=8&&s.score>0?2:1
  const lossCap=past.slice(-2).every(r=>r.netBP<0) ? 0.5 : 2
  return Math.min(cap,lossCap,20/Math.max(1,rms))
}
export function simulate(signals,policy,params=terms){
  if(!policies.includes(policy))throw Error('Invalid policy')
  const {initial,marginRate,closeRatio,costBP,annualRate,duration=30}=params
  if(duration!==30&&(duration!==25||policy!=='2'))throw Error('Invalid duration')
  if(![initial,marginRate,closeRatio,costBP,annualRate].every(Number.isFinite)||initial<=0||
     marginRate<=0||marginRate>1||closeRatio<=0||closeRatio>1||costBP<0||annualRate<0)throw Error('Invalid terms')
  let balance=initial,peak=initial,dd=0,ddPct=0,worst=0,maxMargin=0,minFree=Infinity,minLevel=Infinity
  let trades=0,wins=0,forced=0,denied=0,paused=0,fees=0,finance=0,turnover=0,previous=null,prior=-Infinity
  const sizes={},finished=[]
  for(const s of signals){
    if(!Number.isSafeInteger(s.slot)||s.slot<prior+1800||!['take','warmup','skip'].includes(s.action))throw Error('Unordered or overlapping signals')
    prior=s.slot
    if(s.action==='skip')continue
    const m=policy==='capped'?budget(s,finished):policy==='adaptive'?multiplier(s,previous):policy==='fixed'?1:Number(policy)
    if(!m){paused++;continue}
    const exposure=policy==='fixed'?initial:balance*m
    const required=exposure*marginRate
    if(balance<=0||required>balance+1e-8){denied++;continue}
    if(!Number.isFinite(s.ask)||s.ask<=0||!Array.isArray(s.bids)||![duration+1,duration/5+1].includes(s.bids.length)||
      !Array.from(s.bids).every(p=>Number.isFinite(p)&&p>0)||s.bids[0]>=s.ask)throw Error('Incomplete or invalid quote path')
    const fee=exposure*costBP/10000
    let equity=balance,charge=0,minutes=0
    for(let i=0;i<s.bids.length;i++){
      minutes=i*duration/(s.bids.length-1)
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
    const band=policy==='capped'?(m<1?'below1':m===1?'1':m<2?'between1and2':'2'):m
    sizes[band]=(sizes[band]??0)+1
    if(policy==='capped')finished.push({end:s.slot+2100,netBP:10000*(s.bids.at(-1)/s.ask-1)-costBP-annualRate*10000/17520})
  }
  return {policy,trades,wins,forced,denied,paused,balance,profit:balance-initial,dd,ddPct,worst,maxMargin,
    minFree:trades?minFree:null,minLevel:trades?minLevel:null,fees,finance,turnover,sizes}
}
export const compare=(signals,params=terms)=>policies.map(p=>simulate(signals,p,params))
