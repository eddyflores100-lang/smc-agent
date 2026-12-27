import {learn,predict,config,from} from './model.mjs'
import {summary} from '../profit/buy.mjs'
// Decisions and training are independent of the V4 pause experiment.
const query=`SELECT v.slot,v.issued,m.decided,m.band,m.n,m.score,m.action,
 a.bid,a.ask,a.stamp,a.received,
 b.bid endBid,b.ask endAsk,b.stamp endStamp,b.received endReceived
 FROM xau_buy_v3 v LEFT JOIN xau_adapt_v5 m ON m.slot=v.slot AND m.issued=v.issued
 LEFT JOIN spot_h1_ticks a ON a.slot=v.slot+300
 LEFT JOIN spot_h1_ticks b ON b.slot=v.slot+2100
 WHERE v.verdict='keep' AND v.slot BETWEEN ? AND ? ORDER BY v.slot ASC`
async function tape(db,start,at,settle){
  const rows=(await db.prepare(query).bind(start,at).all()).results
  return rows.map(r=>{
    const state=settle({...r,state:'selected',minutes:30,lag:5},at)
    const bp=state==='missing'||state==='pending'?state:(r.endBid/r.ask-1)*1e4
    return {slot:r.slot,decided:r.decided,action:r.action,band:r.band,n:r.n,score:r.score,bp}
  })
}
export async function recordAdaptive(db,t,issued,clock,settle){
  const hist=await tape(db,from(t),t,settle)
  const p=predict(hist,t)
  const now=clock()
  if(!Number.isSafeInteger(now)||now<issued||now>t+90)return
  await db.prepare(`INSERT INTO xau_adapt_v5(slot,issued,decided,band,n,score,action)
    SELECT ?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM xau_buy_v3 WHERE slot=? AND issued=? AND verdict='keep')
    ON CONFLICT(slot) DO NOTHING`).bind(t,issued,now,p.band,p.n,p.score,p.action,t,issued).run()
}
function count(list){
  const {stressBP,...r}=summary(list.map(v=>Number.isFinite(v.bp)?v.bp-config.cost:v.bp))
  return r
}
export function review(rows,t){
  const valid=rows.filter(r=>r.action&&r.decided<=t)
  const used=valid.filter(r=>r.action!=='skip'),skipped=valid.filter(r=>r.action==='skip')
  const baseline=count(valid),adaptive=count(used),missed=count(skipped)
  return {bands:learn(rows,t),baseline,adaptive,missed,unpaired:rows.length-valid.length,
    warmup:valid.filter(r=>r.action==='warmup').length,
    avoided:skipped.filter(r=>Number.isFinite(r.bp)&&r.bp<config.cost).length,
    deltaBP:adaptive.totalBP-baseline.totalBP}
}
// Ecuador mainland uses UTC-5 year-round. A failed run may retry later the same Saturday.
export function saturday(t){
  const day=new Date((t-18000)*1000)
  if(day.getUTCDay()!==6||day.getUTCHours()<9)return null
  return Math.floor((t-18000)/86400)*86400+50400
}
export async function weekend(db,t,now,settle){
  const start=saturday(t)
  if(start==null||now<t||now>t+90||now>=start+54000)return
  const found=(await db.prepare('SELECT saturday FROM xau_review_v5 WHERE saturday=?').bind(start).all()).results
  if(found.length)return
  const data=review(await tape(db,from(start),start,settle),start)
  await db.prepare('INSERT INTO xau_review_v5(saturday,checked,payload) VALUES(?,?,?) ON CONFLICT(saturday) DO NOTHING')
    .bind(start,now,JSON.stringify(data)).run()
}
export async function learningReport(db,start,t,settle){
  const rows=await tape(db,start,t,settle)
  const result=review(rows,t)
  const last=(await db.prepare('SELECT saturday,checked,payload FROM xau_review_v5 WHERE checked<=? ORDER BY saturday DESC LIMIT 1').bind(t).all()).results[0]
  return {model:'xau-adapt-5',config,...result,
    weekly:last?{saturday:last.saturday,checked:last.checked,...JSON.parse(last.payload)}:null,
    recent:rows.filter(r=>r.action&&r.decided<=t).slice(-12).reverse().map(({bp,...r})=>({...r,
      netBP:Number.isFinite(bp)?bp-config.cost:null,status:Number.isFinite(bp)?'closed':bp}))}
}
