import {test} from 'node:test'
import assert from 'node:assert/strict'
import {feedback,gate} from './feedback.mjs'
import {train,observe,signal,bins} from '../timing/model.mjs'
const t=Date.UTC(2026,10,2,10)/1000
const buy=(slot,bid=100.1)=>({slot,bids:[99.999,100,100,100,100,100,bid],ask:100,action:'take'})
test('first order is always eligible, a pending order cannot already teach the model',()=>{
  const r=feedback([],[{slot:t},{slot:t+1800}])
  assert.equal(r.account.trades,0)
  assert.deepEqual(r.plans.map(x=>x.take),[true,false])
  assert.equal(r.plans[1].n,0)
  assert.throws(()=>feedback([buy(t),buy(t+300)]))
})
test('maturity, expiration and extreme outlier clipping are causal',()=>{
  const prior=[{slot:t-3600,net:10,extra:false},...Array.from({length:5},(_,i)=>({slot:t-86400*(i+1),net:i?-6:2000,extra:true}))]
  const p=gate(t,prior)
  assert.equal(p.take,false)
  assert.equal(p.score,-.8)
  assert.deepEqual(gate(t,[...prior,{slot:t-2190,net:100,extra:true},{slot:t+4000,net:100,extra:true},{slot:t-91*86400,net:100,extra:true}]),p)
  assert.equal(gate(t,prior,'win').take,true)
  assert.equal(gate(t,prior,'loss').take,false)
})
test('skipped reentries train later decisions without crediting skipped profits',()=>{
  const paths=Array.from({length:6},(_,i)=>[buy(t+i*86400),buy(t+i*86400+3600)]).flat()
  const r=feedback(paths)
  assert.equal(r.account.trades,7)
  assert.equal(r.reasons.warmup,5)
  assert.equal(r.reasons.favorable,1)
  assert.equal(r.kept.at(-1).slot,paths.at(-1).slot)
  const bad=paths.map((p,i)=>i%2?buy(p.slot,99):p)
  assert.equal(feedback(bad).account.trades,6)
})
test('yearly fit cannot see its test year, incomplete years, or unsettled prior slots',()=>{
  const history=[2023,2024,2025].flatMap(y=>Array.from({length:145},(_,i)=>({slot:Date.UTC(y,0,1+i,10)/1000,bp:5,bins:[20,20,20]})))
  const fit=train(history,2026)
  assert.equal(fit.n,435)
  assert.deepEqual(fit,train([...history,{slot:fit.cut-1800,bp:2000},{slot:t,bp:1000}],2026))
  assert.throws(()=>train(history.slice(40),2026))
  assert.equal(signal(fit,{slot:t,bins:[20,20,20],move:2},'positive'),true)
  assert.equal(signal(fit,{slot:fit.cut-1,bins:[20,20,20]}),false)
  assert.equal(signal(fit,{slot:Date.UTC(2027,0,1)/1000,bins:[20,20,20]}),false)
})
test('time bins use daylight saving, market and spread filters reject invalid observations',()=>{
  assert.equal(bins(t)[0],10)
  assert.equal(bins(Date.UTC(2026,6,1,10)/1000)[0],12)
  const q={bid:100,ask:100.01}
  assert.ok(observe(t,q,q))
  assert.equal(observe(t,{...q,ask:102},q),null)
  assert.equal(observe(t-2*86400,q,q),null)
})
import {shadowTrials,launch,evaluation} from './feedback.mjs'
import {benchmarks,timing} from './feedback-evidence.mjs'
import {monthly} from './month-evidence.mjs'
test('forward data excludes earlier replay, reports pending decisions, gaps suspend scoring',()=>{
  assert.equal(shadowTrials([],[],t,t).state,'scheduled')
  const pending=[{slot:launch+3600}]
  const v=shadowTrials([buy(t),buy(launch,99)],pending,t,launch+3601)
  assert.equal(v.accounts.base.trades,1)
  assert.equal(v.accounts.loss.plans[0].take,true)
  assert.equal(v.accounts.learn.plans[0].take,false)
  assert.equal(v.accounts.learn.test,'collecting')
  assert.equal(shadowTrials([],[],t,launch+1,true).accounts,null)
  assert.equal(JSON.stringify(v).includes('bids'),false)
})
test('review requires material divergence, three active closed months, positive stress and no extra drawdown',()=>{
  const b={trades:35,active:3,changed:5,profit:1,green:1,dd:1,stress:-1}
  const c={...b,profit:2,green:2,stress:1}
  assert.equal(evaluation(b,c),'review')
  for(const x of [{active:2},{trades:29},{changed:4}])assert.equal(evaluation(b,{...c,...x}),'collecting')
  for(const x of [{stress:0},{dd:2},{green:1},{profit:1}])assert.equal(evaluation(b,{...c,...x}),'hold')
})
test('the two controls agree with all prior period balances at default and double costs',()=>{
  for(const [name,col] of [['long',2],['extension',3]])for(const rule of ['base','daily']){
    const r=benchmarks[name][rule]
    for(const [cost,key] of [['standard','net'],['expensive','stress']]){
      assert.ok(Math.abs(monthly[cost].rules.find(q=>q[0]===rule)[col]-r[key])<1e-5)
    }
  }
  assert.ok(timing.fits.every(f=>f.last+2190<f.cut))
})
test('negative reference outcomes only allow reentry after the timestamp is mature and only on that day',()=>{
  const p=[{slot:t,net:-1,extra:false}]
  assert.equal(gate(t+2190,p,'loss').take,false)
  assert.equal(gate(t+2191,p,'loss').take,true)
  assert.equal(gate(t+86400,p,'loss').why,'first')
  assert.equal(gate(t+3600,[...p,{slot:t+1800,net:80,extra:true}],'loss').take,true)
  assert.equal(gate(t+5400,[...p,{slot:t+1800,net:80,extra:true}],'loss').take,false)
})
test('no partial month credited and no raw quotes returned from prospective accounts',()=>{
  const jan=Date.UTC(2027,0,3,10)/1000
  const paths=[buy(launch),buy(jan),buy(jan+31*86400)]
  const f=shadowTrials(paths,[],launch,jan+32*86400)
  assert.equal(f.accounts.base.active,1)
  assert.equal(f.accounts.loss.green,1)
  assert.equal(f.accounts.learn.changed,0)
  assert.equal(f.accounts.learn.test,'collecting')
  assert.equal(JSON.stringify(f).includes('ask'),false)
})
