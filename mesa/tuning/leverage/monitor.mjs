import {entryReport} from './entry-live.mjs'
import {shadowTrials} from './feedback.mjs'
import {monthlyLive,dailyTrial} from './month.mjs'
import {paperAccount} from './native.mjs'
// Read only. Rebuild trailing virtual accounts from immutable V5 choices on each request.
import {terms,compare} from './engine.mjs'
import {quoteOK} from '../features.mjs'
const query=`SELECT m.slot origin,m.action,m.n,m.score,m.decided,m.issued,
 u.bid uBid,u.ask uAsk,u.stamp uStamp,u.received uReceived,
 s.bid sBid,s.ask sAsk,s.stamp sStamp,s.received sReceived,
 q.slot,q.bid,q.ask,q.stamp,q.received
 FROM xau_adapt_v5 m JOIN xau_buy_v3 v ON v.slot=m.slot AND v.issued=m.issued
 LEFT JOIN spot_h1_ticks u ON u.slot=m.slot-300
 LEFT JOIN spot_h1_ticks s ON s.slot=m.slot
 LEFT JOIN spot_h1_ticks q ON q.slot BETWEEN m.slot+300 AND m.slot+2100
 WHERE v.verdict='keep' AND m.action IN ('warmup','take')
 AND m.slot BETWEEN ? AND ? AND m.decided<=? ORDER BY m.slot,q.slot`
export async function leverageReport(db,start,at){
  const rows=(await db.prepare(query).bind(start,at,at).all()).results
  const selected=new Map()
  for(const r of rows){
    if(!selected.has(r.origin))selected.set(r.origin,[])
    selected.get(r.origin).push(r)
  }
  let pending=0,missing=0
  const paths=[],waiting=[]
  for(const [slot,quotes] of selected){
    const {decided,action,n,score}=quotes[0]
    if(at<slot+2190){pending++;waiting.push({slot,action,n,score});continue}
    if(quotes.length!==7||quotes.some((q,i)=>!quoteOK(q,slot+300+300*i,at))||
       quotes[0].stamp<=decided||Math.abs(quotes[6].stamp-quotes[0].stamp-1800)>90){
      missing++;continue
    }
    paths.push({slot,action,n,score,ask:quotes[0].ask,bids:quotes.map(q=>q.bid)})
  }
  // A hole may conceal a margin close. Never continue with a guessed balance.
  const paper=paperAccount(paths,waiting,missing>0)
  let entry=null
  try{entry=entryReport(selected,start,at)}
  catch{console.error('Entry comparison unavailable')}
  return {entry,version:'xau-leverage-6',feedback:shadowTrials(paths,waiting,start,at,missing>0),terms,selected:selected.size,pending,missing,complete:paths.length,
    paper:{...paper,daily:dailyTrial(paths,waiting,missing>0),monthly:monthlyLive(paths,missing>0||paper.account?.forced>0)},scenarios:missing||!paths.length?[]:compare(paths)}
}
