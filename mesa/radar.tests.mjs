import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {clock,market,predict,parseBBO,validTick,scorecard,grade} from './radar-engine.mjs'
import model from './radar-weights.mjs'
import handler from './worker.mjs'
const references=JSON.parse(readFileSync(new URL('./radar/references.json',import.meta.url)))
for(const ref of references){
  const r=predict(model,ref.slot,ref.prices,ref.macro)
  assert.equal(r.side,ref.side)
  assert.ok(Math.abs(r.score-ref.score)<1e-10)
  for(const [i,v] of ref.votes.entries())assert.ok(Math.abs(r.votes[i]-v)<1e-10)
  assert.equal(predict(model,ref.slot,ref.prices.slice(0,12),ref.macro),null)
  assert.equal(predict(model,ref.slot+300,ref.prices,ref.macro),null)
  assert.equal(predict(model,ref.slot,ref.prices,[]),null)
}
const ts=Date.parse('2026-12-18T22:00:00Z')/1000
const record=[{topo:{platform:'AT',server:'AT'},ts:1797631200076,spreadProfilePrices:[{spreadProfile:'standard',bid:3657.5,ask:3658.19}]}]
const q=parseBBO(record,ts+1)
assert.ok(Math.abs(q.mid-3657.845)<1e-9)
assert.ok(validTick(q,ts,ts+5))
assert.ok(!validTick(q,ts+300,ts+304))
assert.equal(parseBBO(record,ts-10),null)
assert.equal(parseBBO([],ts),null)
assert.equal(market(ts),'weekend')
assert.equal(market(ts+24*3600),'weekend')
assert.equal(clock(Date.parse('2026-07-20T04:00:00Z')/1000).hour,0)
assert.equal(clock(Date.parse('2026-12-21T05:00:00Z')/1000).hour,0)
assert.equal(scorecard([],ts).accuracy,null)
assert.equal(scorecard([],ts).directionalGoal,false)
const row={slot:ts,issued:ts+5,stamp:ts,bid:q.bid,ask:q.ask,side:1,selected:1}
assert.equal(grade(row,ts+300),'open')
assert.equal(grade(row,ts+3800),'missing')
const flat={...row,endStamp:ts+3600,endBid:q.bid,endAsk:q.ask}
assert.equal(grade(flat,ts+3600),'flat')
const up={...flat,endBid:q.bid+.5,endAsk:q.ask+.5}
assert.equal(grade(up,ts+3599),'open')
assert.equal(grade(up,ts+3600),'hit')
assert.equal(grade({...up,side:-1},ts+3600),'miss')
assert.equal(grade({...up,issued:ts+150},ts+3600),'missing')
assert.equal(scorecard([{...up,selected:0}],ts+3600).n,0)
assert.equal(scorecard([up],ts+3600).directionalGoal,false)
for(const [url,marker] of [['/','class="market-switch"'],['/mesa/spot?modo=dummy','id="tutor"'],['/mesa/inicio?s=XAUUSD','id="signal"'],['/mesa/inicio?s=XAUUSD&modo=mesa','id="grafico"'],['/mesa/inicio?s=BTCUSD','id="grafico"']]){
  const r=await handler.fetch(new Request('https://smc.utalabs.tech'+url),{})
  assert.equal(r.status,200)
  assert.ok((await r.text()).includes(marker))
}
assert.doesNotMatch(readFileSync(new URL('./oro.js',import.meta.url),'utf8'),/broker|innerHTML|token|Math.random/)
console.log('XAU spot hourly matched Python on observed data, guarded stale/late quotes, ties, abstentions and market separation')

// Exact boundaries and representative observations shared with the training job.
import {confirmed} from './radar-engine.mjs'
import technical from './technical-weights.mjs'
import {factors as inputs,rate,liveComparison} from './ratings.mjs'
const limit={hits:77,n:100,weeks:8,span:56*86400,coverage:.05,better:true,missing:0}
assert.ok(confirmed(limit))
for(const overrides of [{hits:76},{hits:75},{weeks:7},{n:99},{span:55*86400},{coverage:.049},{better:false},{missing:1}]){
  assert.equal(confirmed({...limit,...overrides}),false)
}
const technicalCases=JSON.parse(readFileSync(new URL('./benchmark/references.json',import.meta.url)))
for(const ref of technicalCases){
  const [slot,p,daily,macro]=ref.case
  const main=predict(model,slot,model.offsets.map(n=>n===1440?daily:p[48-n/5]),macro)
  assert.deepEqual(JSON.parse(JSON.stringify(rate(technical,inputs(slot,p),main))),ref.prediction)
  assert.equal(inputs(slot,p.slice(1)),null)
  assert.equal(inputs(slot,[...p.slice(0,-1),null]),null)
}
const cases=technical.observed
for(const k of ['archive','recent']){
  const v=cases[k]
  const check=model.study[k==='recent'?'extra':'archive']
  assert.equal(v.n,check.total.n)
  assert.equal(v.strategies.base.hits,check.accepted.hits)
  assert.equal(v.strategies.base.n,check.accepted.n)
  for(const s of Object.values(v.strategies)){
    assert.ok(s.n<=v.n&&s.hits<=s.n&&s.above<=s.hits)
    assert.ok(s.common<=s.n&&s.commonHits<=s.common&&s.baseHits<=s.common)
  }
}
assert.equal(cases.recent.strategies.trained.n,64)
assert.equal(cases.recent.strategies.trained.hits,38)
assert.equal(cases.archive.strategies.duo.n,419)
assert.equal(cases.recent.strategies.joint.hits,80)
const sides=Object.fromEntries(Object.keys(cases.recent.strategies).map(k=>[k,1]))
const alternative={...up,alternatives:JSON.stringify({...sides,trend:-1,consensus:0})}
assert.equal(liveComparison([alternative],ts+3000).n,0)
const comp=liveComparison([alternative],ts+3600)
assert.equal(comp.n,1)
assert.equal(comp.strategies.base.hits,1)
assert.equal(comp.strategies.base.above,0)
assert.equal(comp.strategies.trend.common,1)
assert.equal(comp.strategies.trend.commonHits,0)
assert.equal(comp.strategies.consensus.n,0)
assert.equal(comp.strategies.consensus.common,0)
console.log('Strict 76%, forecast parity, coverage, common windows and posted spread verified')

import {combined} from './radar.mjs'
assert.equal(combined.n,11846)
assert.equal(combined.strategies.base.n,2085)
assert.equal(combined.strategies.base.hits,1057)
assert.equal(combined.strategies.trained.n,1399)
assert.equal(combined.strategies.trained.hits,750)
assert.equal(combined.strategies.duo.n,452)
assert.equal(combined.strategies.duo.hits,259)
assert.equal(combined.strategies.duo.above,243)
assert.equal(combined.strategies.duo.commonHits,combined.strategies.duo.baseHits)
console.log('Additional October dates and pooled observed counts verified')
