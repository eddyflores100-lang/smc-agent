import {risk,guard,rules} from './risk.mjs'
import {summary} from '../profit/buy.mjs'
const query=`SELECT v.slot,v.issued,v.verdict,g.decided,g.action,g.spread,g.streak,g.drawdown,
 a.bid,a.ask,a.stamp,a.received,
 b.bid endBid,b.ask endAsk,b.stamp endStamp,b.received endReceived
 FROM xau_buy_v3 v LEFT JOIN xau_guard_v4 g ON v.slot=g.slot AND v.issued=g.issued
 LEFT JOIN spot_h1_ticks a ON a.slot=v.slot+300
 LEFT JOIN spot_h1_ticks b ON b.slot=v.slot+2100
 WHERE v.slot BETWEEN ? AND ? ORDER BY v.slot ASC`
function outcome(r,at,settle){
  const state=settle({...r,state:'selected',minutes:30,lag:5},at)
  if(state==='pending'||state==='missing')return state
  return (r.endBid/r.ask-1)*1e4
}
function current(rows,at,settle){
  return risk(rows.filter(r=>r.action==='take'&&r.decided<=at&&r.slot+2100>at-rules.window)
    .map(r=>({slot:r.slot,bp:outcome(r,at,settle)})),at)
}
export async function recordGuard(db,t,issued,spread,clock,settle){
  if(!Number.isFinite(spread)||spread<=0)return
  const prev=(await db.prepare(query).bind(t-rules.window-2100,t-1).all()).results
  const state=current(prev,t,settle)
  const action=guard(state,spread)
  const time=clock()
  if(time<issued||time>t+90)return
  await db.prepare(`INSERT INTO xau_guard_v4(slot,issued,decided,spread,action,streak,drawdown)
    SELECT ?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM xau_buy_v3 WHERE slot=? AND issued=? AND verdict='keep')
    ON CONFLICT(slot) DO NOTHING`).bind(t,issued,time,spread,action,state.streak,state.drawdown,t,issued).run()
}
function net(list){
  const {stressBP,...result}=summary(list.map(r=>r.netBP??r.status))
  return result
}
export async function reportGuard(db,from,at,settle){
  const rows=(await db.prepare(query).bind(Math.min(from,at-rules.window-2100),at).all()).results
  const ledger=[]
  let unpaired=0
  for(const r of rows){
    if(r.slot<from)continue
    const screened=r.verdict!=='keep'
    if(!screened&&(!r.action||r.decided>at)){unpaired++;continue}
    const bp=outcome(r,at,settle),ok=Number.isFinite(bp)
    ledger.push({slot:r.slot,issued:r.issued,decided:screened?r.issued:r.decided,action:screened?r.verdict:r.action,screened,spreadBP:r.spread,
      streak:r.streak,drawdownBP:r.drawdown,status:ok?'closed':bp,
      entry:ok?r.ask:null,exit:ok?r.endBid:null,
      grossAfterSpreadBP:ok?bp:null,netBP:ok?bp-rules.costBP:null})
  }
  const matched=ledger.filter(r=>!r.screened)
  return {model:'xau-guard-4',rules,unpaired,current:current(rows,at,settle),
    screened:net(ledger.filter(r=>r.screened)),baseline:net(matched),guarded:net(matched.filter(r=>r.action==='take')),
    blocked:net(matched.filter(r=>r.action!=='take')),ledger:ledger.reverse()}
}
