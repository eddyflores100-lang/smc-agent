// Optional Kraken PAXG/USD comparison. Never substitutes for a missing XAU quote.
export function relative(t,at,spot,pax){
  if(pax?.length!==2||spot?.length!==2)return null
  for(let i=0;i<2;i++){
    const q=pax[i],s=spot[i],slot=t+(i-1)*1800
    if(!q||!s||q.slot!==slot||s.slot!==slot||![q.stamp,q.issued,q.bid,q.ask,s.bid,s.ask,s.stamp,s.received].every(Number.isFinite)||
      s.received>at||q.issued>at||q.issued<slot||q.issued>slot+90||q.stamp>q.issued+2||q.stamp<q.issued-60||
      Math.abs(q.stamp-s.stamp)>60||q.bid<=0||s.bid<=0||q.ask<=q.bid||s.ask<=s.bid||q.ask/q.bid>1.002)return null
  }
  const diff=i=>Math.log((pax[i].bid+pax[i].ask)/(spot[i].bid+spot[i].ask))*10000
  return diff(1)-diff(0)
}
// Track possible incremental value; keep this experimental correction out of trade filters.
export function cross(t,f,change,past){
  const recent=past.filter(v=>v.slot+2190<t&&v.slot>=t-21*86400&&Number.isFinite(v.change)).slice(-360)
  const out={change,n:recent.length,active:false}
  if(!Number.isFinite(change)||recent.length<60)return out
  const scaled=q=>Math.max(-2,Math.min(2,q/10))
  const mean=recent.reduce((a,v)=>a+scaled(v.change),0)/recent.length
  for(const [key,label] of [['up','up'],['win','win']]){
    let mass=80,total=0
    for(const v of recent){
      const x=scaled(v.change)-mean
      total+=x*v[label]
      mass+=x*x
    }
    const delta=Math.max(-.03,Math.min(.03,(scaled(change)-mean)*total/mass))
    out[key]=Math.max(.01,Math.min(.99,f[key].online+delta))
  }
  out.active=true
  return out
}
