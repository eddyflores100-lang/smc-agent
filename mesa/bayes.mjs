// Independently implemented for hourly markets. Beta(5,5) + Markov states.
// No startup coefficients or lottery observations are used.
export function transitions(bars){
  let ema9,ema21,last=null,previous=null,keys=null
  const counts=new Map()
  return bars.map(([time,price],i)=>{
    const continuous=i>0&&time-bars[i-1][0]===3600
    ema9=i?ema9+.2*(price-ema9):price
    ema21=i?ema21+(price-ema21)/11:price
    if(!continuous){last=previous=keys=null;return null}
    const y=Number(price>bars[i-1][1])
    if(keys)for(const k of keys){
      const c=counts.get(k)||[0,0]
      c[0]+=y;c[1]++;counts.set(k,c)
    }
    previous=last;last=y
    keys=['one'+last]
    if(previous!==null)keys.push('two'+previous+last)
    if(i>=20)keys.push('ema'+Number(ema9>ema21)+last)
    if(keys.length<3)return null
    const parts=keys.map(k=>{
      const [up,n]=counts.get(k)||[0,0]
      return {p:(up+5)/(n+10),n,up}
    })
    // A mean on the log-odds scale avoids multiplying correlated evidence.
    const z=parts.reduce((s,a)=>s+Math.log(a.p/(1-a.p)),0)/parts.length
    return {raw:1/(1+Math.exp(-z)),parts}
  })
}
export function bayesTrial(bars){
  const seq=transitions(bars)
  let cross=0,denom=1,seen=0
  for(let i=0;i<seq.length;i++){
    const row=seq[i]
    if(!row)continue
    const w=Math.min(1,Math.max(.1,(.2+cross)/denom))
    row.weight=w;row.p=.5+w*(row.raw-.5);row.seen=seen
    if(bars[i+1]?.[0]!==bars[i][0]+3600)continue
    const y=Number(bars[i+1][1]>bars[i][1])
    cross+=(row.raw-.5)*(y-.5);denom+=(row.raw-.5)**2;seen++
  }
  return seq
}
export function bayesRecord(rows){
  const all=rows.filter(r=>r.bayesV===1&&Number.isFinite(r.bayes)&&Number.isFinite(r.smc)&&r.recorded>=r.at&&r.recorded<r.at+1200)
  const settled=all.filter(r=>Number.isFinite(r.result))
  const usable=settled.filter(r=>r.result!==0&&r.bayes!==.5&&r.smc!==.5)
  const wins=key=>usable.filter(r=>Math.sign(r[key]-.5)===r.result).length
  const brier=key=>settled.length?settled.reduce((s,r)=>s+(r[key]-Number(r.result>0))**2,0)/settled.length:null
  return {logged:all.length,settled:settled.length,count:usable.length,hits:wins('bayes'),base:wins('smc'),brier:brier('bayes'),baseBrier:brier('smc')}
}
