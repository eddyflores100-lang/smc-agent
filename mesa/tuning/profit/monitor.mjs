import {summary} from './buy.mjs'
export async function recordBuy(db,t,issued,key){
  if(!key)return
  await db.prepare(`INSERT INTO xau_buy_v3(slot,issued,verdict)
    SELECT ?,?,? WHERE EXISTS(
      SELECT 1 FROM xau_session_v2 s JOIN xau_shadow_v1 f
        ON f.slot=s.slot AND f.issued=s.issued AND f.model='xau-shadow-1'
      WHERE s.slot=? AND s.issued=? AND s.selected=1 AND f.side=1)
    ON CONFLICT(slot) DO NOTHING`).bind(t,issued,key,t,issued).run()
}
const sql=`SELECT s.slot,s.issued,g.verdict,
 a.bid,a.ask,a.stamp,a.received,
 b.bid endBid,b.ask endAsk,b.stamp endStamp,b.received endReceived
 FROM xau_session_v2 s JOIN xau_shadow_v1 f
   ON s.slot=f.slot AND s.issued=f.issued AND f.model='xau-shadow-1'
 LEFT JOIN xau_buy_v3 g ON s.slot=g.slot AND s.issued=g.issued
 LEFT JOIN spot_h1_ticks a ON a.slot=s.slot+300
 LEFT JOIN spot_h1_ticks b ON b.slot=s.slot+2100
 WHERE s.selected=1 AND f.side=1 AND s.slot BETWEEN ? AND ?
 ORDER BY s.slot ASC LIMIT 6000`
export async function buyReport(db,from,at,settle){
  const rows=(await db.prepare(sql).bind(from,at).all()).results
  const before=[],after=[],skipped=[]
  const reasons={drop:0,wide:0,both:0}
  for(const r of rows){
    if(!r.verdict)continue
    const status=settle({...r,state:'selected',minutes:30,lag:5},at)
    const value=status==='pending'||status==='missing'?status:(r.endBid/r.ask-1)*1e4
    before.push(value)
    if(r.verdict==='keep')after.push(value)
    else {reasons[r.verdict]++;skipped.push(value)}
  }
  return {model:'xau-buy-3',minutes:30,lag:5,unpaired:rows.length-before.length,
    before:summary(before),after:summary(after),skipped:summary(skipped),reasons}
}
