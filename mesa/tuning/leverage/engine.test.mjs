import {test} from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {compare,simulate,terms,multiplier,budget} from './engine.mjs'
import {leverageReport} from './monitor.mjs'
const t=1800000000
const flat={...terms,costBP:0,annualRate:0}
const path=(slot=t,bid=101)=>({slot,ask:100,bids:[99.99,100,100,100,100,100,bid],action:'take',score:5,n:24})
const near=(x,y)=>assert(Math.abs(x-y)<1e-7,`${x} != ${y}`)
test('spread, fees, financing and equity compounding',()=>{
  const a=simulate([path()],'2')
  near(a.fees,.2)
  near(a.finance,2000*.08/17520)
  near(a.balance,1020-a.fees-a.finance)
  near(a.maxMargin,100)
  near(simulate([path(),path(t+3600)],'2',flat).balance,1040.4)
  near(simulate([path(),path(t+3600)],'fixed',flat).balance,1020)
})
test('forced closure uses first observed exit, even if price recovers',()=>{
  const p=path()
  p.bids[2]=97
  const a=simulate([p],'20',flat)
  assert.equal(a.forced,1)
  near(a.balance,400)
  near(a.dd,600)
  near(a.minLevel,40)
  assert.equal(simulate([p],'5',flat).forced,0)
  near(simulate([p],'5',flat).dd,150)
})
test('financing stops at exit and rejection needs no margin debit',()=>{
  const p=path()
  p.bids[3]=96
  near(simulate([p],'20').finance,20000*.08*15/(365*1440))
  const refused=simulate([p],'20',{...terms,marginRate:.1})
  assert.deepEqual([refused.denied,refused.balance,refused.fees],[1,1000,0])
})
test('incomplete, out of order and overlapping paths fail',()=>{
  assert.throws(()=>simulate([{...path(),bids:[99,97]}],'1'))
  assert.throws(()=>simulate([path(),path(t+10)],'1'))
  assert.throws(()=>simulate([path(),path(t-1800)],'1'))
  assert.throws(()=>simulate([{...path(),ask:NaN}],'1'))
  assert.throws(()=>simulate([path()],'50'))
})
test('sizing uses only resolved inputs, no extra exposure after a loss',()=>{
  assert.equal(multiplier({...path(),action:'warmup'}),1)
  assert.equal(multiplier({...path(),action:'skip'}),0)
  assert.equal(multiplier({...path(),n:15}),2)
  assert.equal(multiplier(path()),3)
  assert.equal(multiplier(path(),{end:t+300,losses:0}),0)
  const r=simulate([path(t,99),path(t+1800),path(t+3600,99),path(t+7200)],'adaptive',flat)
  assert.equal(r.paused,1)
  assert.deepEqual(r.sizes,{'1':1,'3':1,'0.5':1})
  assert.equal(compare([]).every(x=>x.balance===1000),true)
})
test('seven genuine live quotes, delayed settlement and missing marks',async()=>{
  const sql=new DatabaseSync(':memory:')
  for(const f of ['../../schema.sql','../shadow.sql'])sql.exec(readFileSync(new URL(f,import.meta.url),'utf8'))
  const db={prepare:q=>({bind:(...args)=>({all:()=>({results:sql.prepare(q).all(...args)})})})}
  sql.prepare("INSERT INTO xau_buy_v3 VALUES(?,?,'keep')").run(t,t+2)
  sql.prepare("INSERT INTO xau_adapt_v5 VALUES(?,?,?,0,0,NULL,'warmup')").run(t,t+2,t+3)
  for(let k=1;k<=7;k++){
    const s=t+k*300
    sql.prepare('INSERT INTO spot_h1_ticks VALUES(?,?,?,?,?)').run(s,s,s+1,100+k,100.01+k)
  }
  const get=a=>leverageReport(db,t,a)
  sql.prepare('INSERT INTO spot_h1_ticks VALUES(?,?,?,?,?)').run(t-300,t-300,t-299,100.01,100.02)
  sql.prepare('INSERT INTO spot_h1_ticks VALUES(?,?,?,?,?)').run(t,t,t+1,100,100.01)
  assert.equal((await get(t+2189)).pending,1)
  const start=(await get(t+4)).paper
  assert.equal(start.account.balance,100)
  assert.equal(start.plans[0].x,2)
  assert.equal(start.plans[0].entry,t+300)
  assert.equal(start.plans[0].experiment.x,2)
  assert.equal(start.status,'pending')
  const r=await get(t+2190)
  assert.equal(r.complete,1)
  assert.equal(r.entry.accounts.confirm.trades,1)
  assert.equal(r.entry.accounts.flat5.trades,1)
  near(r.entry.accounts.base.profit,r.paper.account.profit)
  sql.prepare('DELETE FROM spot_h1_ticks WHERE slot=?').run(t)
  const noSignal=await get(t+2190)
  assert.equal(noSignal.entry.state,'missing')
  assert.equal(noSignal.paper.status,'settled')
  assert.equal(r.paper.status,'settled')
  assert.equal(r.paper.monthly.length,1)
  near(r.paper.monthly[0].net,r.paper.account.profit)
  near(r.paper.account.profit,r.scenarios[2].profit/10)
  assert.equal(r.paper.plans.length,0)
  assert.equal(r.scenarios.length,9)
  near(r.scenarios[0].profit,1000*(107/101.01-1)-.1-1000*.08/17520)
  sql.prepare('DELETE FROM spot_h1_ticks WHERE slot=?').run(t+900)
  const b=await get(t+2200)
  assert.deepEqual([b.missing,b.scenarios.length],[1,0])
  assert.equal(b.paper.account,null)
  assert.equal(b.paper.status,'missing')
  assert.deepEqual(b.paper.monthly,[])
})

test('volatility budget caps at 2x, includes only known outcomes and reduces size after losses',()=>{
  const a=Array.from({length:8},(_,i)=>({end:t-3600*(10-i),netBP:5}))
  assert.equal(budget(path(),a),2)
  assert.equal(budget(path(),[...a,{end:t,netBP:-1000}]),2)
  assert.equal(budget(path(),a.slice(0,7)),1)
  assert.equal(budget({...path(),action:'warmup'},a),1)
  assert.equal(budget(path(),a.map(v=>({...v,netBP:80}))),.25)
  assert.equal(budget(path(),a.map(v=>({...v,netBP:-4}))),.5)
})
