// Compute the same causal features and transforms as radar/train.py on paired quotes.
const ny = new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',hourCycle:'h23',hour:'2-digit',weekday:'short'})
export function clock(t){
  const parts=Object.fromEntries(ny.formatToParts(new Date(t*1000)).map(v=>[v.type,v.value]))
  return {day:['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].indexOf(parts.weekday),hour:+parts.hour}
}
export function market(t){
  const {day,hour}=clock(t)
  if(day===5||(day===4&&hour>=17)||(day===6&&hour<18))return 'weekend'
  if(hour===17)return 'break'
  if(day>=5||hour>=16)return 'outside'
  return 'open'
}
export function parseBBO(rows,now){
  const source=Array.isArray(rows)&&rows.find(row=>row?.topo?.platform==='AT'&&row.topo.server==='AT')
  const pair=source?.spreadProfilePrices?.find(v=>v.spreadProfile==='standard')
  if(!Number.isSafeInteger(source?.ts)||!Number.isFinite(pair?.bid)||!Number.isFinite(pair?.ask))return null
  const {bid,ask}=pair
  const stamp=source.ts/1000
  if(bid<=0||ask<=bid||ask/bid>=1.01||stamp>now+2||stamp<now-5*86400)return null
  return {stamp,bid,ask,mid:(bid+ask)/2}
}
export function validTick(quote,slot,now){
  return !!quote && now>=slot && now-slot<=75 && now-quote.stamp<=45 &&
    quote.stamp>=slot-35 && quote.stamp<=now+2 && quote.stamp<=slot+60
}
const avg=a=>a.reduce((s,v)=>s+v,0)/a.length
const sigmoid=v=>1/(1+Math.exp(-v))
const linear=(z,w)=>sigmoid(z.reduce((v,a,i)=>v+a*w[i],w.at(-1)))
const standard=(x,[mu,sd])=>x.map((v,i)=>Math.max(-4,Math.min(4,(v-mu[i])/sd[i])))
function leaf(t,z){
  let j=0
  while(t[j][0]>=0)j=t[j][Math.fround(z[t[j][0]])<=t[j][1]?2:3]
  return t[j][4]
}
export function predict(m,slot,prices,macro){
  if(slot%3600!==0||market(slot)!=='open')return null
  const {hour,day}=clock(slot),session=hour<3?0:hour<8?1:2
  const p=Object.fromEntries(m.offsets.map((k,i)=>[k,prices[i]]))
  if(m.offsets.slice(0,-1).some(k=>!Number.isFinite(p[k])||p[k]<=0)||
    !Array.isArray(macro)||macro.length!==m.columns.length-m.core||macro.some(v=>!Number.isFinite(v)))return null
  const h=prices.slice(0,13)
  if(new Set(h).size<7)return null
  const high=Math.max(...h),low=Math.min(...h),prior=h.slice(3)
  const delta=h.slice(1).map((v,i)=>(h[i]-v)/p[0]*1e4)
  const vol=Math.sqrt(avg(delta.map(v=>v*v)))
  const x={vol,dayAvailable:+(p[1440]>0),weekday:day,sin:Math.sin(hour*Math.PI/12),cos:Math.cos(hour*Math.PI/12)}
  for(const n of [5,15,30,60,120,240,1440])x['r'+n]=p[n]>0?(p[0]/p[n]-1)*1e4:0
  for(let i=0;i<16;i++)x['hour'+i]=+(i===hour)
  x.bias=avg(delta.map(Math.sign))
  x.shock=Math.max(...delta.map(Math.abs))/Math.max(.01,vol)
  x.trend=x.r60/(Math.max(.01,vol)*Math.sqrt(12))
  x.range=(high-low)/p[0]*1e4
  x.position=(p[0]-low)/(high-low)
  x.rejection=+(Math.max(p[5],p[10])>Math.max(...prior)&&p[0]<Math.max(...prior))
  x.reclaim=+(Math.min(p[5],p[10])<Math.min(...prior)&&p[0]>Math.min(...prior))
  x.swing=(p[0]-p[120]-(p[120]-p[240]))/p[0]*1e4
  macro.forEach((v,i)=>{x[m.columns[m.core+i]]=v})
  const z=standard(m.columns.map(k=>x[k]),m.scale)
  const [w,b,out,bias]=m.dense
  const hidden=b.map((v,j)=>Math.tanh(z.reduce((s,k,i)=>s+k*w[i][j],v)))
  const votes=[linear(z,m.linear),linear(z.slice(0,m.core),m.sessions[session]),
    linear(hidden,[...out,...bias]),sigmoid(m.tree[1].reduce((s,t)=>s+leaf(t,z),m.tree[0]))]
  const blend=avg(votes),side=blend>=.5?1:-1
  const std=Math.sqrt(avg(votes.map(v=>(v-blend)**2)))
  const vec=[Math.abs(blend-.5),std,side,...votes.map(v=>Math.abs(v-.5)),
    ...m.qualityCols.map(k=>x[k]),side*x.r15,side*x.r60,side*x.r240]
  const score=linear(standard(vec,m.qualityScale),m.quality)
  if(!Number.isFinite(score)||votes.some(v=>!Number.isFinite(v)))return null
  return {side,score,votes,selected:score>=m.cutoff,session,
    moves:[x.r5,x.r15,x.r60,x.r240,p[1440]>0?x.r1440:null]}
}
// Forward record and independent end quote. Scoring never mutates either.
export function grade(row,now){
  if(!row.side)return 'skip'
  if(row.slot+3600>now||(!row.endStamp&&now<row.slot+3690))return 'open'
  if(!row.endStamp||row.issued>row.slot+90||row.issued<row.slot||
    row.endStamp<=row.issued||Math.abs(row.endStamp-row.stamp-3600)>90)return 'missing'
  const move=Math.sign(Math.round((row.endAsk+row.endBid)*1e6)-Math.round((row.ask+row.bid)*1e6))
  return move===0?'flat':move===row.side?'hit':'miss'
}
export function confirmed({hits,n,span,weeks,coverage,better,missing}){
  // Exact comparison. 76/100 fails the requested strict inequality.
  return n>=100&&weeks>=8&&span>=56*86400&&coverage>=.05&&better&&100*hits>76*n&&missing===0
}
export function clearSpread(r,side=r.side){
  return side===1?r.endBid>r.ask:side===-1&&r.endAsk<r.bid
}
export function scorecard(rows,now){
  const scored=[],recent=[]
  let selected=0,missing=0,flat=0,open=0,raw=0,rawHits=0,gaps=0
  for(const r of rows){
    const outcome=grade(r,now)
    if(r.selected)selected++
    if(!r.side)gaps++
    if(outcome==='hit'||outcome==='miss'){
      raw++
      rawHits+=+(outcome==='hit')
    }
    if(r.selected){
      if(outcome==='hit'||outcome==='miss')scored.push(r)
      else if(outcome==='missing')missing++
      else if(outcome==='flat')flat++
      else if(outcome==='open')open++
    }
    if(recent.length<32)recent.push({...r,outcome})
  }
  const n=scored.length,hits=scored.filter(r=>grade(r,now)==='hit').length
  const up=scored.filter(r=>r.endBid+r.endAsk>r.ask+r.bid).length
  const weeks=new Set(scored.map(r=>Math.floor((r.slot+3*86400)/604800))).size
  const coverage=rows.length?selected/rows.length:null
  const span=n>0?Math.max(...scored.map(r=>r.slot+3600))-Math.min(...scored.map(r=>r.slot)):0
  const accuracy=n?hits/n:null
  const better=n>0&&hits>Math.max(up,n-up)
  const above=scored.filter(r=>clearSpread(r)).length
  const bySide=[1,-1].map(side=>{
    const rr=scored.filter(r=>r.side===side)
    return {side,n:rr.length,hits:rr.filter(r=>grade(r,now)==='hit').length}
  })
  const sessions=[0,1,2].map(session=>{
    const subset=scored.filter(r=>{const {hour}=clock(r.slot);return (hour<3?0:hour<8?1:2)===session})
    return {session,n:subset.length,hits:subset.filter(r=>grade(r,now)==='hit').length}
  })
  return {total:rows.length,raw,rawHits,selected,n,hits,accuracy,weeks,span,up,better,coverage,missing,flat,gaps,open,recent,
    above,bySide,sessions,requiredHits:Math.floor(76*n/100)+1,
    directionalGoal:confirmed({hits,n,span,weeks,coverage,better,missing})}
}
