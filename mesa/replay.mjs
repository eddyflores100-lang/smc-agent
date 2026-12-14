import {forecast} from './model.mjs'
// Non-overlapping evaluation blocks. The earlier warm-up can overlap.
export function replay(series){
  const rows=[]
  for(let end=series.length;end>=250;end-=96){
    const part=series.slice(Math.max(0,end-350),end)
    forecast(part,part.at(-1).time+3600,t=>rows.push(t))
  }
  return rows.sort((a,b)=>a.at-b.at)
}
export function scores(rows){
  const all=rows.filter(x=>Number.isFinite(x.bayes))
  const n=all.length
  const paired=all.filter(r=>r.result!==0&&r.smc!==.5&&r.bayes!==.5)
  const pct=(a,b)=>b?+(a*100/b).toFixed(2):null
  const score=key=>{
    const correct=all.filter(r=>(r[key]>.5)===(r.result>0)).length
    const strong=all.filter(r=>Math.abs(r[key]-.5)>=.05-1e-12)
    const wins=strong.filter(r=>(r[key]>.5)===(r.result>0)).length
    return {correct,rate:pct(correct,n),pairedHits:paired.filter(r=>Math.sign(r[key]-.5)===r.result).length,
      brier:n?+(all.reduce((s,r)=>s+(r[key]-Number(r.result>0))**2,0)/n).toFixed(6):null,
      strong:strong.length,strongHits:wins,coverage:pct(strong.length,n),strongAccuracy:pct(wins,strong.length)}
  }
  return {n,paired:paired.length,flat:all.filter(r=>r.result===0).length,neutral:all.filter(r=>r.smc===.5).length,
    smc:score('smc'),bayes:score('bayes'),adaptive:score('candidate'),raw:score('raw')}
}

// Paired resampling by UTC day keeps simultaneous markets together.
export function dayInterval(rows){
  const days=new Map()
  for(const r of rows){
    const key=Math.floor(r.at/86400)
    const v=days.get(key)||[0,0]
    v[0]++
    v[1]+=Number((r.bayes>.5)===(r.result>0))-Number((r.smc>.5)===(r.result>0))
    days.set(key,v)
  }
  const blocks=[...days.entries()].sort(([a],[b])=>a-b).map(x=>x[1])
  if(!blocks.length)return null
  const differences=[]
  let seed=101
  for(let i=0;i<5000;i++){
    let n=0,sum=0
    for(let j=0;j<blocks.length;j++){
      seed=(Math.imul(seed,1664525)+1013904223)>>>0
      const [count,gap]=blocks[Math.floor(seed/4294967296*blocks.length)]
      n+=count;sum+=gap
    }
    differences.push(100*sum/n)
  }
  differences.sort((a,b)=>a-b)
  return {days:blocks.length,low:+differences[124].toFixed(2),high:+differences[4874].toFixed(2)}
}
