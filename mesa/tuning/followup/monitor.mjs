// Only observations frozen at issue time qualify. Never reconstruct an earlier vote.
const query=`SELECT f.slot,f.issued,f.side,f.state,s.selected,
 a.bid,a.ask,a.stamp,a.received,
 b.bid endBid,b.ask endAsk,b.stamp endStamp,b.received endReceived
 FROM xau_shadow_v1 f LEFT JOIN xau_session_v2 s ON s.slot=f.slot AND s.issued=f.issued
 LEFT JOIN spot_h1_ticks a ON a.slot=f.slot+300
 LEFT JOIN spot_h1_ticks b ON b.slot=f.slot+2100
 WHERE f.model='xau-shadow-1' AND f.slot BETWEEN ? AND ? ORDER BY f.slot DESC LIMIT 6000`
const init=()=>({issued:0,pending:0,missing:0,tie:0,n:0,hits:0,up:0,down:0,spreadWins:0,netN:0,meanBP:null})
export async function delayedReport(db,from,at,settle){
  const rows=(await db.prepare(query).bind(from,at).all()).results
  const original=init(),candidate=init(),common=init(),added=init(),removed=init()
  let eligible=0,gaps=0,unpaired=0
  for(const r of rows){
    if(r.state==='gap'){gaps++;continue}
    if(r.selected==null){unpaired++;continue}
    eligible++
    const a=r.state==='selected',b=r.selected===1
    if(!a&&!b)continue
    const y=settle({...r,minutes:30,lag:5},at)
    const group=a&&b?[original,candidate,common]:a?[original,removed]:[candidate,added]
    for(const o of group){
      o.issued++
      if(y==='pending'||y==='missing'){o[y]++;continue}
      const net=(r.side===1?r.endBid/r.ask-1:1-r.endAsk/r.bid)*1e4
      o.netN++
      o.meanBP=(o.meanBP??0)+(net-(o.meanBP??0))/o.netN
      o.spreadWins+=+(net>0)
      if(y==='tie'){o.tie++;continue}
      o.n++
      o.hits+=+(r.side===y)
      o[y===1?'up':'down']++
    }
  }
  return {model:'xau-session-2',minutes:30,lag:5,checked:rows.length,eligible,gaps,unpaired,
    original,candidate,common,added,removed}
}
