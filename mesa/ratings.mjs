// Independent, published-rule baselines. No vendor recommendations or chart data.
import {clock} from './radar-engine.mjs'
const mean=x=>x.reduce((a,b)=>a+b,0)/x.length
const ema=(x,n)=>x.reduce((v,p)=>v+(p-v)*2/(n+1))
const sign=Math.sign
const sigmoid=x=>1/(1+Math.exp(-x))
function technical(p){
  const last=p.at(-1),prev=p.at(-2)
  const ma=[5,10,15].flatMap(n=>[mean(p.slice(-n)),ema(p,n)]).map(v=>sign(last-v))
  const dif=p.slice(-14).map((v,i)=>v-p[p.length-15+i])
  const range=Math.max(...p.slice(-14))-Math.min(...p.slice(-14))
  const abs=dif.map(Math.abs).reduce((a,b)=>a+b,0)
  const rsi=abs?dif.map(v=>Math.max(0,v)).reduce((a,b)=>a+b,0)/abs:.5
  const pos=range?(last-Math.min(...p.slice(-14)))/range:.5
  const osc=[rsi<.3&&last>prev?1:rsi>.7&&last<prev?-1:0,
    pos<.2&&last>prev?1:pos>.8&&last<prev?-1:0,sign(last-p.at(-11)),sign(ema(p,5)-ema(p,13))]
  const prior=p.slice(-13,-1)
  const hi=Math.max(...prior),lo=Math.min(...prior)
  const breakout=last>hi?1:last<lo?-1:0
  const volatility=Math.sqrt(mean(dif.map(v=>v*v)))/last*1e4
  const trend=mean(ma),momentum=mean(osc)
  const efficiency=abs?(last-p.at(-15))/abs:0
  const rating=(trend+momentum)/2
  return {trend,momentum,breakout,rating,features:[trend,momentum,breakout,rsi,pos,volatility,efficiency,rating]}
}
// Ascending, contiguous samples, including the one at the decision boundary.
export function factors(slot,prices){
  if(prices.length!==49||prices.some(v=>!Number.isFinite(v)||v<=0))return null
  const a=technical(prices),b=technical(prices.filter((_,i)=>i%3===0))
  const ret=[1,3,6,12,24,48].map(i=>1e4*(prices.at(-1)/prices.at(-1-i)-1))
  const {day,hour}=clock(slot)
  const features=[...a.features,...b.features,...ret,day,hour,Math.sin(hour*Math.PI/12),Math.cos(hour*Math.PI/12),
    ...Array.from({length:16},(_,i)=>Number(i===hour)),a.rating*b.rating,a.rating-b.rating,
    ret[0]*b.rating,ret[3]*a.rating,ret[5]*a.rating]
  const agreed=sign(a.rating)===sign(b.rating)
  const consensus=agreed&&Math.min(Math.abs(a.rating),Math.abs(b.rating))>.1?sign(a.rating):0
  const breakout=a.breakout===b.breakout?a.breakout:0
  const trend=sign(ret[3])===sign(ret[5])?sign(ret[3]):0
  return {features,consensus,breakout,trend,fast:a.rating,slow:b.rating}
}
export function rate(model,panel,ref){
  if(!panel||!ref)return null
  const z=panel.features.map((v,i)=>Math.max(-4,Math.min(4,(v-model.center[i])/model.scale[i])))
  const linear=sigmoid(z.reduce((s,v,i)=>s+v*model.coef[i],model.bias))
  const boost=sigmoid(model.trees.reduce((sum,tree)=>{
    let j=0
    while(tree[j][0]>=0)j=tree[j][Math.fround(z[tree[j][0]])<=tree[j][1]?2:3]
    return sum+tree[j][4]
  },model.prior))
  const p=(linear+boost)/2
  if(!Number.isFinite(p))return null
  const trained=Math.abs(p-.5)>=model.cutoff?sign(p-.5):0
  const {consensus,breakout,trend,fast,slow}=panel
  return {fast,slow,p,sides:{base:ref.selected?ref.side:0,consensus,breakout,trend,contrary:-consensus,trained,
    agreement:trained===consensus?trained:0,confirm:ref.selected&&ref.side===consensus?ref.side:0}}
}
