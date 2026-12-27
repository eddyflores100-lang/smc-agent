import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {capture,reportShadow,settle,stats} from './shadow.mjs'
const t=Date.parse('2026-12-21T13:00:00Z')/1000
const event={scheduledTime:t*1000,cron:'*/5 * * * *'}
function fixture(){
  const s=new DatabaseSync(':memory:')
  s.exec(readFileSync(new URL('../schema.sql',import.meta.url),'utf8'))
  s.exec(readFileSync(new URL('./shadow.sql',import.meta.url),'utf8'))
  s.exec(readFileSync(new URL('./paper30.sql',import.meta.url),'utf8'))
  const db={prepare:q=>({bind:(...b)=>({all:()=>({results:s.prepare(q).all(...b)}),run:()=>s.prepare(q).run(...b),q})}),
      batch:arr=>arr.map(x=>x.q.startsWith('SELECT')?x.all():x.run())}
  function fill(a,b){for(let i=a;i<=b;i++){
    const slot=t+i*300,bid=3000+i*.08+.24*Math.sin(i*.25)
    s.prepare('INSERT INTO spot_h1_ticks VALUES(?,?,?,?,?)').run(slot,slot+.15,slot+1,bid,bid+.18)
  }}
  return {s,db,fill}
}
test('deduplicates, does not backfill, and never touches primary or paper30',async()=>{
  const {s,db,fill}=fixture()
  fill(-48,0)
  assert.equal(await capture(db,event,()=>t+91),0)
  let n=0
  assert.equal(await capture(db,event,()=>++n===3?t+91:t+2),0)
  assert.equal(await capture(db,event,()=>t+4),2)
  const rows=()=>s.prepare('SELECT * FROM xau_shadow_v1').all()
  const before=rows()
  assert.equal(before.length,2)
  assert(before.every(v=>v.state!=='gap'))
  fill(1,13)
  await capture(db,event,()=>t+44)
  assert.deepEqual(rows(),before)
  assert.equal(s.prepare('SELECT COUNT(*) n FROM spot_h1_calls').get().n,0)
  assert.equal(s.prepare('SELECT COUNT(*) n FROM paper30_forecasts').get().n,0)
  assert.equal(await capture(db,{...event,scheduledTime:(t+1800)*1000},()=>t+1808),1)
  const a=await reportShadow(db,t+4500)
  assert.deepEqual(a.rows.map(r=>r.checked),[1,2])
  assert.equal(a.rows[0].gap,0)
})
test('missing inputs remain gaps and never become predictions',async()=>{
  const {db,fill}=fixture()
  fill(-47,0)
  await capture(db,event,()=>t+5)
  fill(-48,-48)
  await capture(db,event,()=>t+8)
  const a=await reportShadow(db,t+4500)
  assert(a.rows.every(r=>r.gap===1&&r.eligible===0&&r.selected===0&&r.n===0))
})
test('strict timestamps and correct treatment of ties and missing prices',()=>{
  const r={slot:t,issued:t+2,lag:5,minutes:60,bid:3000,ask:3000.3,stamp:t+300,received:t+301,
    endBid:3001,endAsk:3001.3,endStamp:t+3900,endReceived:t+3901}
  assert.equal(settle(r,t+3900),'pending')
  assert.equal(settle(r,t+3901),1)
  assert.equal(settle({...r,stamp:t+1},t+5000),'missing')
  assert.equal(settle({...r,endBid:3000,endAsk:3000.3},t+5000),'tie')
  const short={...r,lag:0,minutes:30,stamp:t,received:t+1,endStamp:t+1800,endReceived:t+1801}
  assert.equal(settle({...short,endBid:3000.05,endAsk:3000.35},t+5000),0)
  assert.equal(settle({...short,endAsk:3004},t+5000),'missing')
  assert.equal(settle({...short,endStamp:null},t+5000),'missing')
})
test('separates ties, gaps, missing closes and paired reference outcomes',()=>{
  const r={state:'selected',slot:t,issued:t+5,lag:5,minutes:60,bid:3000,ask:3000.3,stamp:t+300,received:t+301,
    endBid:3001,endAsk:3001.3,endStamp:t+3900,endReceived:t+3901,side:1,ref:-1}
  const a=stats({version:'test',minutes:60,delay:5},
    [r,{...r,state:'gap'},{...r,state:'filtered'},{...r,endStamp:null},
      {...r,endBid:3000,endAsk:3000.3},{...r,side:-1,ref:null}],t+5000)
  assert.deepEqual([a.n,a.hits,a.selected,a.checked,a.gap,a.paired,a.sharedHits,a.reference,a.tie,a.missing,a.covered],
    [2,1,4,6,1,1,1,0,1,1,1])
})
test('Session decisions cannot be replayed, replaced or added retroactively',async()=>{
  const {s,db,fill}=fixture()
  fill(-48,0)
  await capture(db,event,()=>t+4)
  const row=()=>s.prepare('SELECT * FROM xau_session_v2').get()
  const first=row()
  assert.equal(first.issued,t+4)
  await capture(db,event,()=>t+25)
  assert.deepEqual(row(),first)
  s.exec('DELETE FROM xau_session_v2')
  await capture(db,event,()=>t+30)
  assert.equal(row(),undefined)
  const c=(await reportShadow(db,t+4500)).comparison
  assert.equal(c.unpaired,1)
  assert.equal(c.eligible,0)
})
test('Compare both gates only on +5 to +35 with spread, gaps, ties and missing closes',async()=>{
  const {s,db,fill}=fixture()
  fill(-48,0)
  await capture(db,event,()=>t+4)
  s.exec("UPDATE xau_shadow_v1 SET side=1,state='selected' WHERE minutes=30")
  s.exec('UPDATE xau_session_v2 SET selected=1')
  const read=async at=>(await reportShadow(db,t+at)).comparison
  fill(1,6)
  assert.equal((await read(2080)).candidate.pending,1)
  assert.equal((await read(2190)).candidate.missing,1)
  fill(7,7)
  const before=await read(2100)
  assert.equal(before.candidate.pending,1)
  const a=await read(2102)
  assert.deepEqual(a.original,a.candidate)
  assert.deepEqual(a.common,a.original)
  assert.equal(a.candidate.hits,1)
  assert.equal(a.candidate.spreadWins,1)
  s.exec('UPDATE spot_h1_ticks SET bid=3000,ask=3000.2')
  const b=await read(2400)
  assert.equal(b.original.n,0)
  assert.equal(b.original.tie,1)
  assert.equal(b.original.netN,1)
  assert(b.original.meanBP<0)
  s.exec("UPDATE xau_shadow_v1 SET state='filtered',side=-1 WHERE minutes=30")
  s.exec('UPDATE spot_h1_ticks SET bid=2999,ask=2999.2 WHERE slot='+(t+2100))
  const c=await read(2400)
  assert.equal(c.added.hits,1)
  assert.equal(c.original.n,0)
  assert(Math.abs(c.added.meanBP-(1-2999.2/3000)*10000)<1e-10)
})

import {decision,summary} from './profit/buy.mjs'
import {recordBuy} from './profit/monitor.mjs'
test('Buy filter is a subset of session longs and uses only signal-time features',()=>{
  const vote={selected:true,side:1}
  const x=Array(95).fill(0)
  x[36]=-.49;x[60]=1.005
  assert.equal(decision(vote,x),'keep')
  assert.equal(decision({...vote,selected:false},x),null)
  assert.equal(decision({...vote,side:-1},x),null)
  assert.equal(decision(vote,[]),null)
  x[36]=-.5
  assert.equal(decision(vote,x),'drop')
  x[60]=1.006
  assert.equal(decision(vote,x),'both')
  x[36]=.2
  assert.equal(decision(vote,x),'wide')
  x[36]=NaN
  assert.equal(decision(vote,x),null)
})
test('Closed P&L excludes missing trades, tracks peak to trough, loss streak and cost stress',()=>{
  const s=summary([-1,12,-3,-4,5,'pending','missing'])
  assert.deepEqual([s.n,s.wins,s.totalBP,s.drawdownBP,s.worstStreak,s.factor,s.stressBP,s.pending,s.missing],
    [5,2,9,7,2,17/8,.8,1,1])
  assert.equal(summary([]).meanBP,null)
  assert.equal(summary([0]).wins,0)
})
test('Immutable verdict uses exact +5 ask and +35 bid, not midpoint or synthetic closes',async()=>{
  const {s,db,fill}=fixture()
  fill(1,6)
  const seed=s.prepare("INSERT INTO xau_shadow_v1 VALUES ('xau-shadow-1',?,?,30,0,'filtered',1,0.5,0.1)")
  const vote=s.prepare("INSERT INTO xau_session_v2 VALUES(?,?,0.05,1)")
  for(const slot of [t,t+1800,t+3600]){seed.run(slot,slot+4);vote.run(slot,slot+4)}
  await recordBuy(db,t,t+6,'drop')
  await recordBuy(db,t,t+4,'keep')
  await recordBuy(db,t,t+4,'drop')
  await recordBuy(db,t+1800,t+1804,'wide')
  assert.equal((await reportShadow(db,t+2100)).buys.after.pending,1)
  assert.equal((await reportShadow(db,t+2200)).buys.after.missing,1)
  fill(7,7)
  const c=(await reportShadow(db,t+5000)).buys
  assert.deepEqual([c.unpaired,c.after.n,c.skipped.missing,c.reasons.wide,c.before.issued],[1,1,1,1,2])
  const q=s.prepare('SELECT * FROM spot_h1_ticks WHERE slot=?')
  assert.equal(c.after.meanBP,(q.get(t+2100).bid/q.get(t+300).ask-1)*1e4)
})

import {recordGuard} from './guard/monitor.mjs'
import {risk,rules,guard} from './guard/risk.mjs'
test('Guard sees only settled, unexpired trades and charges one bp per closing',()=>{
  const slots=[t-14400,t-10800,t-7200]
  const h=slots.map(slot=>({slot,bp:.5}))
  const a=risk(h,t)
  assert.equal(a.action,'streak')
  assert.equal(a.drawdown,1.5)
  assert.equal(a.until,slots[2]+2100+86400)
  assert.equal(risk(h,a.until-1).action,'streak')
  assert.equal(risk(h,a.until).action,'take')
  assert.equal(guard(risk([],t),2),'take')
  assert.equal(guard(risk([],t),2.01),'spread')
  assert.equal(guard(risk([],t),NaN),'missing')
  assert.equal(risk([{slot:t-1800,bp:-1000}],t).action,'pending')
  assert.equal(risk([{slot:t-3600,bp:null}],t).action,'missing')
  assert.throws(()=>risk(h.slice().reverse(),t))
})
test('Rolling peak can block buys even above starting balance and expires after seven days',()=>{
  const h=[{slot:t-7200,bp:150},{slot:t-3600,bp:-99}]
  assert.equal(risk(h,t).action,'drawdown')
  assert.equal(risk(h,t).drawdown,100)
  assert.equal(risk(h,t-3600+2100+rules.window).action,'take')
})
test('Guard cannot rewrite, backdate or count blocked trades. Ledger reconciles to ask and bid.',async()=>{
  const {s,db,fill}=fixture()
  fill(0,55)
  const seed=s.prepare("INSERT INTO xau_buy_v3 VALUES(?,?,'keep')")
  const record=async(slot,spread=1,delay=5)=>recordGuard(db,slot,slot+4,spread,()=>slot+delay,settle)
  for(const i of [0,1,2,4,6,8])seed.run(t+i*1800,t+i*1800+4)
  s.exec('UPDATE spot_h1_ticks SET bid=3000,ask=3000.3')
  await record(t)
  await record(t,3)
  await record(t+1800)
  await record(t+3600)
  await record(t+7200)
  await record(t+10800)
  await record(t+14400,1,91)
  const v=(await reportShadow(db,t+18000)).controls
  assert.deepEqual(v.ledger.map(r=>r.action),['streak','take','take','pending','take'])
  assert.equal(v.unpaired,1)
  assert.equal(v.guarded.n,3)
  assert.equal(v.blocked.n,2)
  assert.equal(v.current.action,'streak')
  assert.equal(v.ledger[0].netBP,(3000/3000.3-1)*1e4-1)
  assert(Math.abs(v.guarded.totalBP+v.blocked.totalBP-v.baseline.totalBP)<1e-8)
})

import {predict,learn,config} from './adapt/model.mjs'
import {recordAdaptive,saturday} from './adapt/monitor.mjs'
test('V5 learns losses and forgone wins, without future, missing or expired outcomes',()=>{
  const h=Array.from({length:8},(_,i)=>({slot:t-(i+1)*86400,bp:-3}))
  assert.equal(predict(h.slice(1),t).action,'warmup')
  const a=predict(h,t)
  assert.deepEqual([a.action,a.score,a.n],['skip',-4,8])
  assert.deepEqual(predict([...h,{slot:t+3600,bp:40},{slot:t-1800,bp:-1},{slot:t-3600,bp:'missing'},
    {slot:t-91*86400,bp:200}],t),a)
  const b=predict([...h,{slot:t-9*86400,bp:200,action:'skip'}],t)
  assert.equal(b.action,'take')
  assert.equal(b.score,(-32+config.cap)/9)
  assert.equal(b.totalBP,167)
  assert.equal(learn(h,t).filter(z=>z.n).length,1)
  assert.throws(()=>predict([...h,h[0]],t))
})
test('Immutable decisions, same-slot pairing and outcome-based re-entry from observed quotes',async()=>{
  const {s,db}=fixture()
  const seed=s.prepare("INSERT INTO xau_buy_v3 VALUES(?,?,'keep')")
  const q=s.prepare('INSERT INTO spot_h1_ticks VALUES(?,?,?,?,?)')
  for(let i=8;i>=0;i--){
    const slot=t-i*86400
    seed.run(slot,slot+4)
    q.run(slot+300,slot+300,slot+301,2999.85,3000)
    const exit=i?2999.3:3010
    q.run(slot+2100,slot+2100,slot+2101,exit,exit+.15)
    await recordAdaptive(db,slot,slot+4,()=>slot+5,settle)
  }
  await recordAdaptive(db,t,t+4,()=>t+12,settle)
  const a=(await reportShadow(db,t+3600)).learning
  assert.equal(a.recent[0].decided,t+5)
  assert.equal(a.recent[0].action,'skip')
  assert.equal(a.adaptive.n,8)
  assert.equal(a.missed.wins,1)
  assert.equal(a.baseline.n,9)
  assert(a.deltaBP<0)
  const next=t+86400
  seed.run(next,next+4)
  await recordAdaptive(db,next,next+4,()=>next+91,settle)
  await recordAdaptive(db,next,next+6,()=>next+8,settle)
  assert.equal((await reportShadow(db,next+100)).learning.unpaired,1)
  await recordAdaptive(db,next,next+4,()=>next+10,settle)
  assert.equal((await reportShadow(db,next+200)).learning.recent[0].action,'take')
})
test('Saturday audit is idempotent, in Quito time, never a trade or an invented win',async()=>{
  const {s,db}=fixture()
  const sat=Date.UTC(2027,0,2,14)/1000
  assert.equal(saturday(sat-1),null)
  assert.equal(saturday(sat+3600),sat)
  assert.equal(saturday(sat+54000),null)
  for(const at of [sat,sat,sat+1800]){
    assert.equal(await capture(db,{...event,scheduledTime:at*1000},()=>at+8),0)
  }
  assert.equal(s.prepare('SELECT count(*) n FROM xau_review_v5').get().n,1)
  assert.equal(s.prepare('SELECT count(*) n FROM xau_shadow_v1').get().n,0)
  assert.equal(s.prepare('SELECT count(*) n FROM xau_buy_v3').get().n,0)
  const r=await reportShadow(db,sat+3600)
  assert.equal(r.learning.weekly.checked,sat+8)
  assert.equal(r.learning.weekly.adaptive.n,0)
})
