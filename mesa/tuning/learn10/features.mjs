// Only the 49 observed bid/ask closes through decision time are used. No synthetic OHLC or volume.
import {eligible,features} from '../features.mjs'
import {feature,vettedTick} from '../../paper30.mjs'
import {bins} from '../timing/model.mjs'
const sum=a=>a.reduce((s,x)=>s+x,0)
const mean=a=>sum(a)/a.length
const ratio=(a,b,fallback=0)=>Math.abs(b)>1e-12?a/b:fallback
const squares=a=>sum(a.map(v=>v*v))
const ema=(a,n)=>{
  let m=a[0]
  return a.map(v=>m+=2*(v-m)/(n+1))
}
function rsi(d,n){
  let up=0,down=0
  d.forEach((v,i)=>{
    const k=1/Math.min(n,i+1)
    up+=k*(Math.max(v,0)-up)
    down+=k*(Math.max(-v,0)-down)
  })
  return 100*ratio(up,up+down,.5)
}
export const names=['ny','london','utc','weekday','r5','r30','r60','r240','spread','vol240',
  'rsi6','rsi14','macd','hist','pctB','width','er10','kamaGap','r2','downShare','jump','volRatio',
  'autocorr','vr3','skew','costRisk','spreadRatio','spreadChange','turns','shock','rangePos','rev']
export const basicCount=10
export function inputs(t,quotes,known){
  if(!eligible(t,30))return null
  const f=features(t,quotes,known)
  if(!f||feature(vettedTick(quotes[48],t,known),vettedTick(quotes[42],t-1800,known)).reason)return null
  const p=quotes.map(q=>(q.ask+q.bid)/2),s=quotes.map((q,i)=>1e4*(q.ask-q.bid)/p[i])
  const d=p.slice(1).map((v,i)=>v-p[i]),r=p.slice(1).map((v,i)=>1e4*Math.log(v/p[i]))
  const v=Math.max(.01,Math.sqrt(squares(r)/48)),a=r.slice(-12),rv=squares(a)
  const er=i=>ratio(Math.abs(p[i]-p[i-10]),sum(d.slice(i-10,i).map(Math.abs)))
  let kama=mean(p.slice(0,10))
  for(let i=10;i<=48;i++)kama+=(2/31+(2/3-2/31)*er(i))**2*(p[i]-kama)
  const fast=ema(p,12),slow=ema(p,26),mac=fast.map((q,i)=>q-slow[i])
  const scale=1e4/(p[48]*v)
  const band=p.slice(-20),m=mean(band),sd=Math.sqrt(squares(band.map(q=>q-m))/20)
  const level=p.slice(-12),price=level.map(q=>q-mean(level)),time=level.map((_,i)=>i-5.5)
  const r2=ratio(sum(price.map((x,i)=>x*time[i]))**2,squares(price)*squares(time))
  const bpv=Math.PI/2*12/11*sum(a.slice(1).map((x,i)=>Math.abs(x*a[i])))
  const auto=ratio(sum(a.slice(1).map((x,i)=>x*a[i])),rv)
  const vr=ratio(squares(a.slice(2).map((q,i)=>q+a[i]+a[i+1]))/30,rv/12)
  const z=[...bins(t),new Date(t*1000).getUTCDay(),f[36],f[39],f[40],f[42],s[48],v,
    rsi(d,6),rsi(d,14),mac[48]*scale,(mac[48]-ema(mac,9)[48])*scale,
    .5+ratio(p[48]-m,4*sd),4e4*sd/m,er(48),(p[48]-kama)*scale,r2,ratio(squares(a.filter(x=>x<0)),rv,.5),
    Math.max(0,ratio(rv-bpv,rv)),Math.sqrt(rv/12)/v,auto,vr,ratio(mean(a.map(x=>x**3)),(rv/12)**1.5),
    s[48]/v,s[48]/mean(s),s[48]-mean(s.slice(-7,-1)),f[49],Math.max(...a.map(Math.abs))/v,
    f[47],f[36]*f[40]]
  if(z.length!==names.length||!z.every(Number.isFinite))throw Error('Indicator layout')
  return {x:z,original:f}
}
export function target(entry,exit){
  if(![entry,exit].every(q=>q&&Number.isFinite(q.bid)&&Number.isFinite(q.ask)&&q.ask>q.bid&&q.bid>0))return null
  const gross=(exit.bid/entry.ask-1)*10000,net=gross-1-.08*10000/17520
  const dir=Math.sign(Math.round((exit.bid+exit.ask)*1e6)-Math.round((entry.bid+entry.ask)*1e6))
  return {gross,net,up:Number(dir>0),win:Number(net>0),dir}
}
