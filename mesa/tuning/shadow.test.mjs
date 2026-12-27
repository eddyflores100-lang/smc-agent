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
