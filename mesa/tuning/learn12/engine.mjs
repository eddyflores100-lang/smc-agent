// Decision data ends at t. The barriers are in bp of the executable entry price.
import {bins} from '../timing/model.mjs'
const mid=q=>(q.ask+q.bid)/2
const spread=q=>1e4*(q.ask-q.bid)/mid(q)
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v))
const valid=q=>q&&Number.isFinite(q.bid)&&Number.isFinite(q.ask)&&q.bid>0&&q.ask>q.bid&&q.ask/q.bid<1.01
export const sessions=['asia','london','ny','other']
export function describe(t,tape,x){
  if(tape.length!==49||!tape.every(valid)||!Number.isSafeInteger(t)||t%1800)throw Error('Decision grid')
  const [ny,london,utc]=bins(t)
  const session=ny>=16&&ny<34?'ny':london>=16&&london<34?'london':utc<18?'asia':'other'
  const p=tape.map(mid),price=p[48],cost=spread(tape[48])
  // 12 reference closes end before the two observations used to detect a rejection.
  const past=p.slice(35,47),hi=Math.max(...past),lo=Math.min(...past)
  const falseUp=+(p[47]>hi&&price<=hi),falseDown=+(p[47]<lo&&price>=lo)
  const r=p.slice(-12).map((v,i)=>1e4*Math.log(v/p[36+i]))
  const pressure=r.reduce((s,v)=>s+v,0)/Math.max(.01,r.reduce((s,v)=>s+Math.abs(v),0))
  const vol=Math.sqrt(r.reduce((s,v)=>s+v*v,0)/12)
  const R=clamp(Math.max(3*(1+cost),Math.sqrt(6)*(.6*vol+.4*x[9])),6,65)
  const angle=u=>Math.PI*u/24
  const move=(i)=>clamp(Math.log(price/p[48-i])*1e4/R,-4,4)
  const z=[move(1),move(3),move(6),move(12),move(48),pressure,falseUp,falseDown,
    +(price>hi),+(price<lo),Math.log(R),Math.log(1+cost),cost/R,x[21],x[26],x[19],x[16],x[11]/100,
    x[13],x[22],x[24],x[29],Math.sin(angle(utc)),Math.cos(angle(utc)),
    ...sessions.slice(0,3).flatMap(s=>session===s?[1,pressure,move(1),move(48),cost/R]:[0,0,0,0,0]),
    ...Array.from({length:48},(_,i)=>+(ny===i))]
  if(!z.every(Number.isFinite))throw Error('Nonfinite model input')
  return {z,session,price,pressure,falseUp,falseDown,cost,R,
    floor:Math.max(price*(1-R/1e4),Math.min(lo,price*(1-.45*R/1e4))),
    ceiling:Math.min(price*(1+R/1e4),Math.max(hi,price*(1+.45*R/1e4)))}
}
export function enter(plan,q,side){
  if(![1,-1].includes(side)||!valid(q))throw Error('Bad entry')
  if(spread(q)>Math.min(4,plan.R/3))return 'spread'
  const p=mid(q)
  if(side===1?p<=plan.floor:p>=plan.ceiling)return 'invalid'
  if(side*(p/plan.price-1)*1e4>=.75*plan.R)return 'late'
  return 'ok'
}
// The model learns both potential paths even if the gate abstained. Observed closes only.
// Targets are capped at the stated level, losses include adverse jumps. No optimistic stop fills.
export function settle(R,side,path,stress=1){
  if(![1,-1].includes(side)||!Number.isFinite(R)||R<6||R>65||![1,2].includes(stress)||
     ![7,31].includes(path.length)||!Array.from(path).every(valid))throw Error('Incomplete or invalid path')
  const price=side===1?path[0].ask:path[0].bid,step=30/(path.length-1)
  let stages=0,open=1,banked=0,reason='expiry',worst=0,minute=30
  const level=[.75*R,1.25*R,2*R],size=[.5,.25,.25]
  const net=i=>side*1e4*((side===1?path[i].bid:path[i].ask)/price-1)-stress*(1+800*step*i/(365*1440))
  const fixed=net(path.length-1)
  for(let i=0;i<path.length;i++){
    const v=net(i)
    worst=Math.min(worst,banked+open*v)
    if(v<=(stages?0:-R)){
      reason=stages?'protect':'stop';minute=i*step
      banked+=open*v;open=0;break
    }
    while(stages<3&&v>=level[stages]){
      banked+=size[stages]*level[stages];open-=size[stages];stages++
    }
    if(!open){reason='complete';minute=i*step;break}
  }
  return {bp:banked+open*fixed,first:+(stages>0),stages,minute,reason,worst,fixed}
}
export const heads=['up','buy','sell','longEV','shortEV']
export function estimate(m,z,t){
  if(z.length!==m.mean.length||z.length!==m.scale.length||!(m.last+2190<t))throw Error('Training cutoff or layout')
  const x=z.map((v,i)=>clamp((v-m.mean[i])/m.scale[i],-8,8))
  const out={}
  for(const k of heads){
    const w=m[k]
    if(w.length!==x.length+1)throw Error('Parameter layout')
    const a=x.reduce((s,v,i)=>s+v*w[i+1],w[0])
    if(!Number.isFinite(a))throw Error('Corrupt forecast')
    out[k]=k.endsWith('EV')?a:1/(1+Math.exp(-a))
  }
  return out
}
export function decide(t,context,m,history){
  const {z,...plan}=context
  const raw=estimate(m,z,t),p={...raw}
  const prior=history.filter(r=>r.slot+2190<t&&r.slot>=t-21*86400).slice(-360)
  const delta=Object.fromEntries(heads.map(k=>[k,0]))
  let weight=0,prev=-Infinity
  for(const [i,r] of prior.entries()){
    if(!Number.isSafeInteger(r.slot)||r.slot%1800||r.slot<=prev)throw Error('Not chronological')
    prev=r.slot
    const w=(r.session===plan.session?1:.35)*2**((i+1-prior.length)/120)
    for(const k of heads){
      if(!Number.isFinite(r.error[k]))throw Error('Missing outcome')
      delta[k]+=w*clamp(r.error[k],-2,2)
    }
    weight+=w
  }
  for(const k of heads){
    const ev=k.endsWith('EV'),cap=ev?.08:.035
    // Shrink the update relative to the offline estimate. Never fit a label still in progress.
    const d=prior.length>=30?clamp(delta[k]/(weight+240),-cap,cap):0
    p[k]=clamp(raw[k]+d,ev?-2:.001,ev?2:.999)
  }
  const side=p.up>=.5?1:-1
  const choice=side===1?p.longEV:p.shortEV,opposite=side===1?p.shortEV:p.longEV
  const reject=side===1?plan.falseUp:plan.falseDown
  const reason=reject?'rejection':plan.cost/plan.R>.25?'spread':
    choice<=.04||choice<=opposite?'edge':Math.abs(p.up-.5)<.02?'uncertain':'candidate'
  return {...plan,p,raw,n:prior.length,last:prior.at(-1)?.slot??null,side,reason}
}
export function feedback(slot,plan,y,buy,sell){
  const observed={up:y.up,buy:buy.first,sell:sell.first,longEV:buy.bp/plan.R,shortEV:sell.bp/plan.R}
  return {slot,session:plan.session,error:Object.fromEntries(heads.map(k=>[k,observed[k]-plan.raw[k]]))}
}
