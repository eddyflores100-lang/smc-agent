// Binance spot. Times are UTC seconds. Each origin is the end of a completed hour.
export const pairs=['BTCUSDT','ETHUSDT','SOLUSDT','XRPUSDT','BNBUSDT','PAXGUSDT']
export const priceColumns=10
export function hour(raw){
  if(!Array.isArray(raw)||raw.length<11)return null
  const [time,open,high,low,close,volume,end,cash,trades,,taker]=raw.map(v=>v===''||v==null?NaN:Number(v))
  const unit=time>=1e15?1e6:1e3
  const at=time/unit
  if(![time,open,high,low,close,volume,end,cash,trades,taker].every(Number.isFinite)||
     !Number.isSafeInteger(time)||!Number.isSafeInteger(end)||!Number.isSafeInteger(trades)||
     at%3600||at<=0||end!==time+3600*unit-1||low<=0||low>Math.min(open,close)||
     high<Math.max(open,close)||cash<=0||volume<=0||trades<=0||taker<0||taker>cash)return null
  return {at,open,high,low,close,cash,trades,taker}
}
const mean=a=>a.reduce((s,x)=>s+x,0)/a.length
const ret=(a,b)=>Math.log(a/b)*10000
export function vector(bars){
  if(bars.length<25)return null
  const window=bars.slice(-25),b=window.at(-1)
  if(!b||window.some((v,i)=>!v||v.at!==b.at-(24-i)*3600))return null
  const prev=window.slice(0,-1)
  const phase=2*Math.PI*((b.at/3600+1)%24)/24
  const momentum=n=>ret(b.close,prev.at(-n).close)
  const width=Math.log(b.high/b.low)*10000
  const location=b.high===b.low?0:(2*b.close-b.high-b.low)/(b.high-b.low)
  const normal=mean(prev.map(v=>Math.abs(ret(v.close,v.open))))
  const direction=v=>2*v.taker/v.cash-1
  const pressure=direction(b)
  const f=[momentum(1),momentum(2),momentum(4),momentum(12),momentum(24),width,location,normal,Math.sin(phase),Math.cos(phase),
    pressure,mean(window.slice(-4).map(direction)),mean(prev.map(direction)),
    Math.log(b.cash/mean(prev.map(v=>v.cash))),Math.log(b.trades/mean(prev.map(v=>v.trades))),
    pressure*Math.abs(momentum(1)),pressure*width,location*Math.abs(pressure)]
  return f.every(Number.isFinite)?f:null
}
export function probability(features,model){
  if(!features||features.length!==model.w.length)return null
  let logit=model.bias
  for(let i=0;i<features.length;i++)logit+=model.w[i]*Math.max(-4,Math.min(4,(features[i]-model.mean[i])/model.scale[i]))
  return Number.isFinite(logit)?1/(1+Math.exp(-logit)):null
}
