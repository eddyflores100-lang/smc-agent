import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {ensureFit,record11,report11} from './monitor.mjs'
import {capture,reportShadow} from '../shadow.mjs'
import {DAY} from './models.mjs'
import {label} from './training.mjs'
const day=Date.UTC(2026,11,29)/1000
const t=day+14*3600
function fixture(){
  const s=new DatabaseSync(':memory:')
  for(const path of ['../../schema.sql','../shadow.sql','../paper30.sql'])
    s.exec(readFileSync(new URL(path,import.meta.url),'utf8'))
  const db={prepare:q=>({bind:(...b)=>({all:()=>({results:s.prepare(q).all(...b)}),run:()=>s.prepare(q).run(...b),q})}),
    batch:a=>a.map(q=>q.q.startsWith('SELECT')?q.all():q.run())}
  const insert=s.prepare('INSERT INTO spot_h1_ticks VALUES(?,?,?,?,?)')
  for(let slot=day-6*DAY;slot<=t+3600;slot+=300){
    const i=(slot-t)/300,bid=3000+.07*i+Math.sin(i*.4)*.25+.7*Math.cos(.05*i)
    const d=new Date(slot*1000)
    if(d.getUTCDay()===6||d.getUTCDay()===0)continue
    insert.run(slot,slot+.1,slot+2,bid,bid+.2)
  }
  const quotes=()=>s.prepare('SELECT * FROM spot_h1_ticks WHERE slot BETWEEN ? AND ? ORDER BY slot').all(t-14400,t)
  const post=at=>capture(db,{scheduledTime:at*1000,cron:'*/5 * * * *'},()=>at+5)
  return {db,s,post,quotes}
}
test('One refit per UTC day even on retry. No observation taken from today, immutable prior ledger',async()=>{
  const {db,s,post}=fixture()
  await post(day+300)
  const model=await ensureFit(db,t,()=>t+8)
  assert.equal(model.trained,day+305)
  assert(model.n>=60&&model.last+2190<day)
  assert.equal(s.prepare('SELECT count(*) n FROM xau_forecast_v11').get().n,0)
  assert.equal(s.prepare('SELECT count(*) n FROM xau_forecast_v10').get().n,0)
  await post(t)
  const get=k=>s.prepare('SELECT * FROM xau_forecast_v'+k).all()
  const before=[get(10),get(11)]
  assert.equal(before[1].length,1)
  await post(t)
  assert.deepEqual([get(10),get(11)],before)
  assert.equal(before[1][0].base_issued,before[0][0].issued)
  const fit=await ensureFit(db,t+DAY,()=>t+DAY+8)
  assert.notEqual(fit.day,model.day)
  assert.notEqual(JSON.parse(fit.body).neural.layer[0][0],JSON.parse(model.body).neural.layer[0][0])
  assert.equal(s.prepare('SELECT count(*) n FROM xau_model_v11').get().n,2)
  assert.equal((await report11(db,t+2200)).model.day,day)
})
test('Forecast labels, unavailable outcomes, timestamp checks and summary privacy',async()=>{
  const {db,s,post}=fixture()
  await post(t)
  assert.equal((await report11(db,t+2189)).pending,1)
  const r=(await reportShadow(db,t+2190)).experiment
  assert.equal(r.closed,1);assert.equal(r.checked,1);assert.equal(r.pending,0)
  assert.equal(r.reference.n,1);assert.equal(r.scores.v10.up.n,1)
  assert.equal(r.readiness.ok,false);assert.equal(r.scores.macro.up.n,0)
  assert.equal(r.last.state.up.ar,'waiting')
  assert(!/layer|payload|ask|bids/.test(JSON.stringify(r)))
  s.prepare('DELETE FROM spot_h1_ticks WHERE slot=?').run(t+2100)
  const missing=await report11(db,t+2300)
  assert.equal(missing.missing,1);assert.equal(missing.closed,0)
  assert.equal(missing.accounts,null)
  assert.equal(label(t,t+5,null,null,t+2101),'pending')
})
test('No late backfill and no insertion without the matching original measurement',async()=>{
  const {db,s,quotes}=fixture()
  await record11(db,t,t+5,quotes(),t+4,()=>t+7)
  assert.equal((await report11(db,t+10)).checked,0)
  s.prepare("INSERT INTO xau_shadow_v1 VALUES('xau-shadow-1',?,?,30,0,'filtered',1,.5,.5)").run(t,t+5)
  s.prepare('INSERT INTO xau_forecast_v10 VALUES(?,?,49,1,?)').run(t,t+6,JSON.stringify({up:{online:.49},win:{online:.45}}))
  await record11(db,t,t+7,quotes(),t+4,()=>t+8)
  await record11(db,t,t+5,quotes(),t+4,()=>t+92)
  assert.equal((await report11(db,t+120)).checked,0)
  await record11(db,t,t+5,quotes(),t+4,()=>t+8)
  const r=await report11(db,t+2200)
  assert.equal(r.accounts.paths.v10.n,1)
  assert.equal(r.accounts.paths.v10.profit,r.accounts.paths.control.profit)
  s.prepare('DELETE FROM spot_h1_ticks WHERE slot=?').run(t+900)
  assert.equal((await report11(db,t+2200)).accounts.missing,true)
})
