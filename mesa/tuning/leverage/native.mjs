// V7. Pure paper account. Decisions at t, nominal at t+5, final mark no later than t+35.
import {terms,simulate} from './engine.mjs'
export const defaults=Object.freeze({...terms,initial:100,mode:'paper',defaultX:2,maxX:5})
const levels=[1,2,3,5]
const mean=xs=>xs.reduce((a,x)=>a+x,0)/xs.length
const clamp=(x,lo,hi)=>Math.min(hi,Math.max(lo,x))
export function plan({slot,action,n,score},history){
  if(!Number.isSafeInteger(slot)||!['take','warmup','skip'].includes(action))throw Error('Invalid signal')
  if(action==='skip')return {slot,x:0,reason:'skip'}
  const past=history.filter(h=>h.slot+2190<slot&&h.slot>=slot-90*86400).slice(-24)
  const count=past.length
  const width=count>=8?clamp(Math.round(2*Math.sqrt(mean(past.map(h=>h.moveBP**2)))),20,60):40
  let x=defaults.defaultX,reason='base'
  const losses=past.slice(-2)
  if(past.at(-1)?.returnBP<=-75||losses.length===2&&losses.every(h=>h.returnBP<0)){
    x=1;reason='loss'
  }else if(count>=8){
    // Penalize downside variance. Each alternative sees the same historical net return per dollar.
    const utility=m=>mean(past.map(h=>{
      const r=m*h.netBP/10000
      return Math.log(Math.max(1e-9,1+r))-4*Math.min(0,r)**2
    }))
    const cap=action==='take'&&n>=8&&Number.isFinite(score)&&score>0?(count>=16&&score>=3?5:3):2
    x=levels.filter(m=>m<=cap).reduce((a,m)=>utility(m)>utility(a)?m:a,1)
    reason=x===1?'weak':x===2?'base':'positive'
  }
  const stopBP=Math.min(width,Math.floor(100/x))
  return {slot,x,reason,count,stopBP,targetBP:2*stopBP}
}
export function replay(paths,params=defaults,unit=false){
  const {initial,costBP,annualRate,marginRate,closeRatio}=params
  if(![initial,costBP,annualRate,marginRate,closeRatio].every(Number.isFinite)||initial<=0||
    costBP<0||annualRate<0||marginRate<=0||marginRate>1||closeRatio<=0||closeRatio>1)throw Error('Invalid parameters')
  let balance=initial,peak=initial,dd=0,ddPct=0,worst=0,fees=0,finance=0,maxMargin=0,minFree=Infinity
  let wins=0,denied=0,prior=-Infinity
  const history=[],sizes={},exits={time:0,stop:0,target:0,margin:0}
  for(const s of paths){
    const p=plan(s,history)
    if(s.slot<prior+1800)throw Error('Overlapping or unordered signals')
    prior=s.slot
    if(!p.x)continue
    if(!Number.isFinite(s.ask)||s.ask<=0||!Array.isArray(s.bids)||![7,31].includes(s.bids.length)||
      !Array.from(s.bids).every(v=>Number.isFinite(v)&&v>0)||s.bids[0]>=s.ask)throw Error('Invalid price path')
    const x=unit?1:p.x,notional=balance*x,margin=notional*marginRate
    if(balance<=0||margin>balance+1e-8){denied++;continue}
    const fee=notional*costBP/10000
    let equity=balance,charge=0,exit='time',minutes=0
    for(let i=0;i<s.bids.length;i++){
      minutes=30*i/(s.bids.length-1)
      charge=notional*annualRate*minutes/(365*1440)
      const move=s.bids[i]/s.ask-1
      equity=balance+move*notional-fee-charge
      peak=Math.max(peak,equity)
      dd=Math.max(dd,peak-equity)
      ddPct=Math.max(ddPct,100*(peak-equity)/peak)
      minFree=Math.min(minFree,equity-margin)
      if(equity<=margin*closeRatio){exit='margin';break}
      if(move*10000<=-p.stopBP+1e-9){exit='stop';break}
      if(move*10000>=p.targetBP-1e-9){exit='target';break}
    }
    const pnl=equity-balance,netBP=pnl/notional*10000
    // Unit control follows the same decisions and exits, using the shadow policy for the brake.
    history.push({...p,netBP,returnBP:p.x*netBP,moveBP:10000*(s.bids.at(-1)/s.ask-1),exit,minutes})
    exits[exit]++;sizes[x]=(sizes[x]??0)+1
    balance=equity;fees+=fee;finance+=charge;wins+=Number(pnl>0)
    maxMargin=Math.max(maxMargin,margin);worst=Math.min(worst,pnl)
  }
  const trades=history.length
  return {history,result:{policy:unit?'control':'native',trades,wins,balance,profit:balance-initial,
    dd,ddPct,worst,maxMargin,minFree:trades?minFree:null,fees,finance,forced:exits.margin,denied,paused:0,sizes,exits}}
}

// The variable candidate above failed both replays. Retain the original V5 exits by default.
export function paperAccount(paths,waiting=[],blocked=false){
  const {initial,defaultX:x}=defaults
  const settings={version:'xau-paper-7',mode:'paper',initial,x,exitMinutes:30}
  if(blocked)return {...settings,status:'missing',account:null,plans:[],candidate:null}
  const account=simulate(paths,String(x),defaults)
  const trial=replay(paths)
  const status=account.balance<=0?'halted':waiting.length?'pending':account.trades?'settled':'ready'
  const plans=status==='halted'?[]:waiting.filter(s=>s.action==='take'||s.action==='warmup').map(s=>({
    slot:s.slot,x,entry:s.slot+300,exit:s.slot+2100,experiment:plan(s,trial.history)
  }))
  return {...settings,status,account,plans,candidate:trial.result}
}
