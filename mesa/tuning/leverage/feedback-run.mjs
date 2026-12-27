import {defaults} from './native.mjs'
import {calendar} from './month.mjs'
import {feedback} from './feedback.mjs'
const output={}
for(const mode of ['base','daily','learn','win','loss']){
  function calc(params){
    const kept=mode==='base'?paths:mode==='daily'?paths.filter((s,i)=>!i||Math.floor(paths[i-1].slot/86400)!==Math.floor(s.slot/86400)):feedback(paths,[],params,mode).kept
    const a=calendar(kept,extra?'2026-11':'2025-01',extra?'2026-12':'2026-10','base',params)
    const full=a.rows.slice(0,-1)
    const returns=kept.map(s=>simulate([s],'2',params).profit)
    const best=Math.max(0,...returns)/100
    return {net:a.balance-100,dd:a.dd,wins:a.wins,n:a.trades,positive:full.filter(m=>m.net>0).length,withoutBest:a.balance/(1+best)-100,
      worst:Math.min(...full.map(m=>m.pct)),factor:returns.filter(v=>v>0).reduce((s,v)=>s+v,0)/-returns.filter(v=>v<0).reduce((s,v)=>s+v,0)}
  }
  const a=calc(defaults),b=calc({...defaults,costBP:2,annualRate:.16})
  const r=output[mode]={...a,stress:b.net,greenStress:b.positive}
  console.log('FEEDBACK',name,mode,JSON.stringify(r,(_,v)=>typeof v==='number'?+v.toFixed(6):v))
}
writeFileSync('out.json',JSON.stringify(output,null,2))
