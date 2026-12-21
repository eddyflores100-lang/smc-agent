// Score only the calls stamped by the scheduler. This module never writes history.
import model,{study} from './review-weights.mjs'
import {delayedResult} from './window.mjs'
import {clearSpread} from './radar-engine.mjs'
const time=t=>Number.isFinite(t)?new Date(1000*t).toISOString():''
const direction=v=>v===1?'sube':v===-1?'baja':''
const verdict={pending:'pendiente',hit:'acierto',miss:'fallo',missing:'sin_datos',flat:'empate',pass:'descartada'}
export function evaluateReview(rows,now){
  const calls=[]
  for(const row of rows){
    if(!row.review||row.issued>now)continue
    const r=JSON.parse(row.review)
    if(r.version!==model.version||![-1,1].includes(r.direction)||![-1,0,1].includes(r.opponent)||
      ![r.p,r.score].every(v=>Number.isFinite(v)&&v>=0&&v<=1)||r.accepted!==(r.score>=model.cut)||
      r.direction!==(r.p>=.5?1:-1)||r.conflict!==(r.opponent!==0&&r.direction!==r.opponent))continue
    const {slot,issued,startStamp:stamp,startBid:bid,startAsk:ask,finishStamp:closeStamp,finishBid:endBid,finishAsk:endAsk}=row
    const test={slot,issued,stamp,bid,ask,closeStamp,endBid,endAsk,side:r.direction}
    const outcome=delayedResult(test,now)
    const closed=['hit','miss','flat'].includes(outcome)
    calls.push({...test,...r,outcome,cleared:closed?clearSpread(test):null})
  }
  const all=calls.filter(c=>['hit','miss'].includes(c.outcome))
  const selected=calls.filter(c=>c.accepted)
  const scored=all.filter(c=>c.accepted)
  const up=scored.filter(c=>c.endBid+c.endAsk>c.bid+c.ask).length
  const common=scored.filter(c=>c.opponent!==0)
  const hits=arr=>arr.filter(c=>c.outcome==='hit').length
  return {version:model.version,study,logged:calls.length,accepted:selected.length,used:all.length,unfilteredHits:hits(all),
    n:scored.length,hits:hits(scored),constant:Math.max(up,scored.length-up),above:scored.filter(c=>c.cleared).length,
    comparable:common.length,commonHits:hits(common),technical:common.filter(c=>c.conflict?c.outcome==='miss':c.outcome==='hit').length,
    pending:selected.filter(c=>c.outcome==='pending').length,missing:selected.filter(c=>c.outcome==='missing').length,
    flat:selected.filter(c=>c.outcome==='flat').length,conflicts:calls.filter(c=>c.conflict).length,
    latest:calls[0]??null,calls}
}
export function reviewCSV(review){
  const lines=['version,origen_utc,emitido_utc,propuesta,tecnico,discrepan,aceptada,entrada_utc,bid_entrada,ask_entrada,cierre_utc,bid_final,ask_final,resultado_propuesta,resultado_filtrado,cubrio_diferencial']
  for(const c of review.calls){
    lines.push([review.version,time(c.slot),time(c.issued),direction(c.side),direction(c.opponent),c.conflict?'si':'no',
      c.accepted?'si':'no',time(c.stamp),c.bid,c.ask,time(c.closeStamp),c.endBid,c.endAsk,
      verdict[c.outcome],c.accepted?verdict[c.outcome]:'descartada',c.cleared==null?'':c.cleared?'si':'no'].join(','))
  }
  return lines.join('\r\n')+'\r\n'
}
