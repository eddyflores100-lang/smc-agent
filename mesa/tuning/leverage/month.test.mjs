import {test} from 'node:test'
import assert from 'node:assert/strict'
import {calendar} from './month.mjs'
import {defaults} from './native.mjs'
import {simulate} from './engine.mjs'
const t=Date.UTC(2026,0,1)/1000
const path=(slot=t,end=101)=>({slot,ask:100,bids:[99.999,100,100,100.2,100,100,end],action:'take'})
const run=(paths,rule='base')=>calendar(paths,'2026-01','2026-03',rule)
const near=(a,b)=>assert(Math.abs(a-b)<1e-8)
test('month of realized exit, no reset of principal, empty months kept',()=>{
  const paths=[path(t),path(t+31*86400-1800,99)]
  const r=run(paths)
  assert.deepEqual(r.rows.map(v=>v.trades),[1,1,0])
  near(r.rows[1].pct,100*r.rows[1].net/r.rows[0].balance)
  near(r.rows[2].balance,simulate(paths,'2',defaults).balance)
  near(r.rows.reduce((a,v)=>a+v.net,100),r.balance)
})
test('monthly thresholds freeze new signals only when the outcome was known and reset next month',()=>{
  for(const [rule,price] of [['lock',101],['brake',99]]){
    const r=run([path(t,price),path(t+1800,price),path(t+3600,price),path(t+31*86400,price)],rule)
    assert.deepEqual(r.rows.map(v=>v.trades),[2,1,0])
  }
})
test('short close at 15 min with pro rata financing ignores later recovery or crash',()=>{
  for(const n of [7,31]){
    const a=path()
    a.bids=Array(n).fill(99.99);a.bids[(n-1)/2]=100.2;a.bids[n-1]=80
    near(run([a],'short').balance,100+.4-.02-200*.08*15/(365*1440))
  }
})
test('spread decision sees only entry quotes',()=>{
  const a=path()
  a.bids[0]=99.98
  assert.equal(run([a],'tight').trades,0)
  assert.equal(run([path(t,99)],'tight').trades,1)
  assert.throws(()=>run([path(t),path(t)]))
  assert.throws(()=>run([path(t-86400)]))
  assert.throws(()=>run([],'invalid'))
})
test('cooldown waits for a known loss, daily cap and cooldown expire the following UTC day',()=>{
  const a=[path(t,99),path(t+1800),path(t+3600),path(t+86400)]
  assert.equal(run(a,'cool').trades,3)
  assert.equal(run(a,'daily').trades,2)
})
test('relative spread learns only from earlier entries, trail uses settled peak',()=>{
  const p=Array.from({length:21},(_,i)=>path(t+i*3600))
  p[20].bids[0]=99.98
  assert.equal(run(p,'relative').trades,20)
  assert.equal(run([path(t),path(t+3600,99),path(t+7200)],'trail').trades,2)
})
import {monthly} from './month-evidence.mjs'
import {historical} from './evidence.mjs'
import {monthlyLive} from './month.mjs'
test('published month amounts tie out to both independent 2x accounts and reset at November',()=>{
  for(const k of ['standard','expensive']){
    const {rules,rows}=monthly[k]
    assert.equal(rules.length,9)
    assert.equal(new Set(rows.map(r=>r.month)).size,24)
    for(const [period,list] of [['long',rows.slice(0,22)],['extension',rows.slice(22)]]){
      const ref=historical[period][k].find(v=>v.policy==='2')
      let balance=100
      for(const row of list){
        assert(Math.abs(100*row.net/balance-row.pct)<1e-5)
        balance+=row.net
        assert(Math.abs(balance-row.balance)<1e-5)
      }
      assert(Math.abs(balance-ref.balance/10)<1e-5)
      assert.equal(list.reduce((a,v)=>a+v.trades,0),ref.trades)
    }
  }
  const full=monthly.standard.rows.filter(r=>!['2026-10','2026-12'].includes(r.month))
  assert.equal(full.length,22)
  assert.equal(full.filter(r=>r.net>0).length,10)
})
test('no projected return for unknown or inactive months',()=>{
  assert.deepEqual(monthlyLive([],false),[])
  assert.deepEqual(monthlyLive([path()],true),[])
  assert.deepEqual(monthlyLive([path(),path(t+62*86400)]).map(v=>v.month),['2026-01','2026-03'])
})
import {dailyTrial} from './month.mjs'
test('only first eligible UTC slot including unresolved decisions and blocked prices',()=>{
  assert.equal(dailyTrial([],[],true),null)
  const r=dailyTrial([path(),path(t+1800)],[path(t+3600),path(t+86400),path(t+88200)])
  assert.deepEqual(r.plans,[t+86400])
  assert.equal(r.account.trades,1)
  near(r.monthly[0].net,r.account.profit)
  for(const k of ['standard','expensive']){
    const trial=monthly[k].rules.find(v=>v[0]==='daily')
    for(const [i,list] of [[2,monthly[k].daily.slice(0,22)],[3,monthly[k].daily.slice(22)]]){
      assert(Math.abs(list.reduce((a,v)=>a+v.net,0)-trial[i])<1e-5)
    }
  }
})
