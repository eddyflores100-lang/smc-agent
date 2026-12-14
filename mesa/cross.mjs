// Match by opening timestamp. Never fill gaps across closed sessions.
function returns(bars){
  const out=new Map()
  for(let i=Math.max(1,bars.length-96);i<bars.length;i++){
    if(bars[i].time-bars[i-1].time===3600)out.set(bars[i].time,Math.log(bars[i].close/bars[i-1].close))
  }
  return out
}
export function peers(entry,all){
  const x=returns(entry.obs.bars)
  const rows=[]
  for(const next of all){
    if(next.symbol===entry.symbol||!next.obs.live||next.obs.closed!==entry.obs.closed)continue
    const y=returns(next.obs.bars)
    const pairs=Array.from(x,([t,a])=>[a,y.get(t)]).filter(r=>Number.isFinite(r[1]))
    const n=pairs.length
    if(n<30)continue
    const avg=k=>pairs.reduce((s,r)=>s+r[k],0)/n
    const mx=avg(0),my=avg(1)
    let xx=0,yy=0,xy=0
    for(const [a,b] of pairs){xx+=(a-mx)**2;yy+=(b-my)**2;xy+=(a-mx)*(b-my)}
    if(xx*yy>0)rows.push({symbol:next.symbol,n,r:Math.round(1000*xy/Math.sqrt(xx*yy))/1000,
        move:Math.sign(y.get(entry.obs.closed-3600)??0)})
  }
  rows.sort((a,b)=>Math.abs(b.r)-Math.abs(a.r))
  return rows
}
