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
