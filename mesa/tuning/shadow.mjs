import {ensureFit,record11,report11} from './learn11/monitor.mjs'
import {record10,report10} from './learn10/monitor.mjs'
import {leverageReport} from './leverage/monitor.mjs'
// Prospective simulation only. The collector provides all prices. No data-provider calls.
import {recordAdaptive,weekend,saturday,learningReport} from './adapt/monitor.mjs'
import {recordGuard,reportGuard} from './guard/monitor.mjs'
import {decision} from './profit/buy.mjs'
import {recordBuy,buyReport} from './profit/monitor.mjs'
import {session} from './followup/session.mjs'
import {delayedReport} from './followup/monitor.mjs'
import {features,eligible,quoteOK} from './features.mjs'
import {review,estimate} from './inference.mjs'
import risk from './risk.mjs'
import models from './weights.mjs'
import tech from '../technical-weights.mjs'
import {rate,factors} from '../ratings.mjs'
import {feature,vettedTick,collectorSlot} from '../paper30.mjs'
const now=()=>Math.floor(Date.now()/1000)
const specs=[risk,models[30]]
export function choose(m,t,tape,when){
  const h=m.minutes
  if(!eligible(t,h))return null
  const x=features(t,tape,when)
  if(!x)return null
  if(h===30){
    const mom=feature(vettedTick(tape[48],t,when),vettedTick(tape[42],t-1800,when))
    if(mom.reason)return null
    return estimate(m,x)
  }
  const panel=factors(t,tape.map(q=>(q.bid+q.ask)/2))
  const technical=rate(tech,panel,{side:0,selected:false})
  return technical?review(m,x,technical.p):null
}
export async function capture(db,event,clock=now){
  const t=collectorSlot(event?.scheduledTime),start=clock()
  if(t===null||event.cron!=='*/5 * * * *'||start<t||start>t+90)return 0
  // Pre-warm models outside the prediction path, including sessions after a holiday.
  if(t%1800){
    if(t%3600===300)try{await ensureFit(db,t,clock)}catch{console.error('V11 daily training unavailable')}
    return 0
  }
  if(saturday(t)!==null){
    await weekend(db,t,start,settle)
    return 0
  }
  const due=specs.filter(m=>eligible(t,m.minutes))
  if(!due.length)return 0
  const quotes=(await db.prepare('SELECT slot,stamp,received,bid,ask FROM spot_h1_ticks WHERE slot BETWEEN ? AND ? ORDER BY slot').bind(t-14400,t).all()).results
  const inputsAt=clock()
  if(inputsAt<start||inputsAt>t+90)return 0
  const calls=due.map(m=>choose(m,t,quotes,inputsAt))
  const tree=calls.find(v=>v?.minutes===30)
  let vote,key,spread
  try{
    if(tree){
      const x=features(t,quotes,inputsAt)
      vote=session(t,x,tree)
      key=decision(vote,x)
      if(key==='keep')spread=Math.exp(x[61])
    }
  }
  catch{console.error('Session vote unavailable')}
  const issued=clock()
  if(issued<inputsAt||issued>t+90)return 0
  const statements=due.map((m,i)=>{
    const a=calls[i]
    return db.prepare(`INSERT INTO xau_shadow_v1
      (model,slot,issued,minutes,lag,state,side,p,score) VALUES (?,?,?,?,?,?,?,?,?)
      ON CONFLICT(model,slot) DO NOTHING`)
      .bind(m.version,t,issued,m.minutes,m.delay||0,!a?'gap':a.selected?'selected':'filtered',
            a?.side??null,a?.p??null,a?.edge??null)
  })
  await db.batch(statements)
  if(vote){
    try{
      await db.prepare(`INSERT INTO xau_session_v2(slot,issued,raw,selected)
        SELECT ?,?,?,? WHERE EXISTS (SELECT 1 FROM xau_shadow_v1
          WHERE model='xau-shadow-1' AND slot=? AND issued=? AND state!='gap')
        ON CONFLICT(slot) DO NOTHING`).bind(t,issued,vote.raw,+vote.selected,t,issued).run()
    }catch{console.error('Session vote storage unavailable')}
  }
  if(key){
    try{await recordBuy(db,t,issued,key)}
    catch{console.error('Buy filter storage unavailable')}
  }
  if(key==='keep'){
    try{await recordGuard(db,t,issued,spread,clock,settle)}
    catch{console.error('Guard simulation storage unavailable')}
    try{await recordAdaptive(db,t,issued,clock,settle)}
    catch{console.error('Adaptive simulation unavailable')}
  }
  if(due.some(m=>m.minutes===30)){
    try{await record10(db,t,issued,quotes,inputsAt,clock)}
    catch{console.error('V10 probability storage unavailable')}
    try{await record11(db,t,issued,quotes,inputsAt,clock)}
    catch{console.error('V11 comparison unavailable')}
  }
  return statements.length
}
const read=`SELECT f.model,f.slot,f.issued,f.minutes,f.lag,f.state,f.side,f.p,
 a.bid,a.ask,a.stamp,a.received,
 b.bid endBid,b.ask endAsk,b.stamp endStamp,b.received endReceived,
 CASE WHEN f.minutes=60 AND c.version='spot-h1-v1' AND c.selected=1 AND c.issued<=f.slot+90 THEN c.side
      WHEN f.minutes=30 AND d.version='paper30-v3' AND d.issued<=f.slot+90 THEN d.direction END ref
 FROM xau_shadow_v1 f
 LEFT JOIN spot_h1_ticks a ON a.slot=f.slot+60*f.lag
 LEFT JOIN spot_h1_ticks b ON b.slot=f.slot+60*(f.lag+f.minutes)
 LEFT JOIN spot_h1_calls c ON c.slot=f.slot AND f.minutes=60
 LEFT JOIN paper30_forecasts d ON d.slot=f.slot AND f.minutes=30
 WHERE f.model=? AND f.slot>=? AND f.slot<=? ORDER BY f.slot DESC LIMIT 6000`
export function settle(r,at){
  if(r.state==='gap')return 'gap'
  const t=r.slot+r.lag*60,end=t+r.minutes*60
  if(at<end)return 'pending'
  const q={slot:t,bid:r.bid,ask:r.ask,stamp:r.stamp,received:r.received}
  const b={slot:end,bid:r.endBid,ask:r.endAsk,stamp:r.endStamp,received:r.endReceived}
  if(!quoteOK(q,t,r.lag?at:r.issued)||!quoteOK(b,end,at)||
     (r.lag&&q.stamp<=r.issued)||b.stamp<=r.issued||Math.abs(b.stamp-q.stamp-r.minutes*60)>90)
    return at<end+90?'pending':'missing'
  if(r.minutes===30&&!r.lag){
    if(!vettedTick(q,t,r.issued)||!vettedTick(b,end,at))return 'missing'
    const move=((b.bid+b.ask)/(q.bid+q.ask)-1)*1e4
    if(Math.abs(move)>1000)return 'missing'
    return Math.abs(move)<=.5?0:Math.sign(move)
  }
  const dir=Math.sign(Math.round((b.bid+b.ask)*1e6)-Math.round((q.bid+q.ask)*1e6))
  return dir||'tie'
}
export function stats(m,rows,at){
  const out={model:m.version,minutes:m.minutes,lag:m.delay||0,checked:rows.length,last:rows[0]?.issued??null,
    eligible:0,selected:0,gap:0,missing:0,pending:0,tie:0,n:0,hits:0,paired:0,sharedHits:0,reference:0,
    up:0,down:0,flat:0,covered:0}
  const weeks=new Set()
  let first=Infinity,last=0
  for(const r of rows){
    if(r.state==='gap'){out.gap++;continue}
    out.eligible++
    if(r.state!=='selected')continue
    out.selected++
    const direction=settle(r,at)
    if(typeof direction==='string'){out[direction]++;continue}
    out.n++
    out[direction>0?'up':direction===0?'flat':'down']++
    out.hits+=+(r.side===direction)
    out.covered+=+(r.side===1?r.endBid>r.ask:r.endAsk<r.bid)
    if([-1,0,1].includes(r.ref)){
      out.paired++
      out.sharedHits+=+(r.side===direction)
      out.reference+=+(r.ref===direction)
    }
    weeks.add(Math.floor((r.slot+259200)/604800))
    first=Math.min(first,r.slot)
    last=Math.max(last,r.slot+60*(r.minutes+r.lag))
  }
  return {...out,weeks:weeks.size,span:out.n?(last-first)/86400:0,
    constant:Math.max(out.up,out.down,out.flat),coverage:rows.length?out.selected/rows.length:null}
}
export async function reportShadow(db,at=now()){
  const from=at-120*86400
  const results=await db.batch(specs.map(m=>db.prepare(read).bind(m.version,from,at)))
  let comparison=null
  try{comparison=await delayedReport(db,from,at,settle)}
  catch{console.error('Session comparison unavailable')}
  let buys=null
  try{buys=await buyReport(db,from,at,settle)}
  catch{console.error('Buy comparison unavailable')}
  let controls=null
  try{controls=await reportGuard(db,from,at,settle)}
  catch{console.error('Guard simulation unavailable')}
  let learning=null
  try{learning=await learningReport(db,from,at,settle)}
  catch{console.error('Adaptive report unavailable')}
  let leverage=null
  try{leverage=await leverageReport(db,from,at)}
  catch{console.error('Margin simulation unavailable')}
  let probability=null
  try{probability=await report10(db,at)}
  catch{console.error('V10 probability report unavailable')}
  let experiment=null
  try{experiment=await report11(db,at)}
  catch{console.error('V11 report unavailable')}
  return {at,from,experiment,probability,comparison,buys,controls,learning,leverage,rows:specs.map((m,i)=>stats(m,results[i].results,at))}
}
