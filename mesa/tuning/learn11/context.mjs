// Only inputs already available in the collector at the instant of the decision.
// USD and TNX have a two-day publication lag. DFII10 has a four-day lag.
const day=86400,cap=v=>Math.max(-1,Math.min(1,v))
const recent=(m,t,ttl)=>Number.isSafeInteger(m?.created)&&m.created<=t&&m.created>t-ttl
export function snapshot(t,macro,news){
  const output={usd:null,ten:null,real:null,news:null,dates:{},stories:0}
  if(recent(macro,t,36*3600)){
    for(const [source,k,min,scale] of [['USD','usd',2,50],['TNX','ten',2,4],['DFII10','real',4,4]]){
      const row=macro.sources?.[source]
      if(!/^\d{4}-\d{2}-\d{2}$/.test(row?.day)||!Number.isFinite(row.value))continue
      const origin=Date.parse(row.day+'T00:00:00Z')/1000
      const age=Math.floor(t/day)-origin/day
      if(!Number.isInteger(age)||age<min||age>min+2||origin+min*day>macro.created)continue
      const i=macro.columns?.indexOf(source),v=macro.x?.[i]
      if(!Number.isInteger(i)||i<0||macro.columns[i+1]!==source+'Valid'||macro.x?.[i+1]!==1||!Number.isFinite(v))continue
      output[k]=cap(v*scale)
      output.dates[k]=origin
    }
  }
  const gold=news?.markets?.XAUUSD
  if(recent(news,t,24*3600)&&Number.isSafeInteger(gold?.n)&&gold.n>=3&&Number.isFinite(gold.sentiment)&&Math.abs(gold.sentiment)<=1){
    output.news=gold.sentiment;output.stories=gold.n;output.dates.news=news.created
  }
  return output
}
export const factors=['usd','ten','real','news']
// Average errors per independent issue, so a daily news batch never counts as 48 releases.
// Estimate one shrunk residual slope per factor and target using only older vintages.
export function contextModel(t,current,p,rows){
  const delta={up:0,win:0},used=[]
  for(const k of factors){
    if(!Number.isFinite(current[k])||!Number.isSafeInteger(current.dates[k])||current.dates[k]>t)continue
    const observations=new Map()
    for(const r of rows){
      if(r.slot+2190>=t||r.slot<t-30*day)continue
      const v=r.ctx?.[k],stamp=r.ctx?.dates?.[k]
      if(!Number.isFinite(v)||!Number.isSafeInteger(stamp)||stamp>=current.dates[k]||stamp>r.slot)continue
      const o=observations.get(stamp)??{x:v,n:0,up:0,win:0}
      o.n++;o.up+=r.y.up-r.p.v10.up;o.win+=r.y.win-r.p.v10.win
      observations.set(stamp,o)
    }
    const batch=Array.from(observations.values()).filter(v=>v.n>=3)
    if(batch.length<5)continue
    const mean=batch.reduce((s,v)=>s+v.x,0)/batch.length
    const ss=batch.reduce((s,v)=>s+(v.x-mean)**2,0)
    if(ss<.01)continue
    used.push(k)
    for(const key of ['up','win']){
      const xy=batch.reduce((s,v)=>s+(v.x-mean)*v[key]/v.n,0)
      delta[key]+=(current[k]-mean)*xy/(ss+8)
    }
  }
  if(!used.length)return {used,forecast:null}
  const adjust=key=>Math.max(.01,Math.min(.99,p[key]+.03*cap(delta[key]/(.03*used.length))))
  return {used,forecast:{up:adjust('up'),win:adjust('win')}}
}
