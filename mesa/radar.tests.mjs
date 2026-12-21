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

import {DatabaseSync} from 'node:sqlite'
import {events,agenda,eventAt,eventFile} from './calendar.mjs'
import {archive,archiveCSV} from './radar.mjs'
import evidence from './evidence.mjs'
assert.equal(events.length,32)
assert.ok(events.every((x,i)=>i===0||x.at>events[i-1].at))
assert.equal(new Set(events.map(x=>x.at)).size,32)
const first=events[0].at
assert.equal(first,Date.parse('2027-01-08T13:30:00Z')/1000)
assert.equal(events[7].at,Date.parse('2027-03-17T18:00:00Z')/1000)
assert.equal(agenda(first-3601).active,null)
assert.equal(agenda(first-3600).active.at,first)
assert.equal(agenda(first+3600).active,null)
assert.equal(agenda(first).upcoming.length,31)
assert.equal(agenda(events.at(-1).at+7200).upcoming.length,0)
assert.equal(eventAt(first-1800).category,'empsit')
assert.equal(eventAt(first+1800),null)
assert.ok(eventFile().split('\r\n').every(s=>Buffer.byteLength(s)<=75))
assert.equal(eventFile().match(/BEGIN:VEVENT/g).length,32)
assert.equal(eventFile(true).match(/TRIGGER:-PT15M/g).length,32)
assert.ok(!eventFile().includes('VALARM'))
const icsRoute=await handler.fetch(new Request('https://smc.utalabs.tech/mesa/spot/agenda.ics'),{})
assert.equal(await icsRoute.text(),eventFile())
assert.match(icsRoute.headers.get('Content-Type'),/^text\/calendar/)
for(const field of ['','abc','2027-00','2026-13','2026-1','2026-12%27']){
  const response=await handler.fetch(new Request('https://smc.utalabs.tech/mesa/spot/registro?mes='+field),{})
  assert.equal(response.status,400)
}
// SQLite exercises the production joins on test-only boundary cases. It never touches D1.
const mem=new DatabaseSync(':memory:')
mem.exec('CREATE TABLE spot_h1_calls(slot INTEGER,issued INTEGER,version TEXT,side INTEGER,selected INTEGER,reason TEXT,detail TEXT); CREATE TABLE spot_h1_ticks(slot INTEGER PRIMARY KEY,stamp INTEGER,bid REAL,ask REAL)')
const historyDB={prepare:sql=>({bind:(...args)=>({all:()=>({results:mem.prepare(sql).all(...args)})})})}
const dec=Date.parse('2026-12-01T05:00:00Z')/1000
assert.equal(await archive(historyDB,'2027-01',dec),null)
assert.equal((await archive(historyDB,'2026-12',dec)).rows.length,0)
const add=mem.prepare('INSERT INTO spot_h1_calls VALUES(?,?,?,?,?,?,?)')
const tick=mem.prepare('INSERT INTO spot_h1_ticks VALUES(?,?,?,?)')
for(let i=-1;i<=34;i++){
  const t=dec+i*3600
  tick.run(t,t+.523,100+i,100.25+i)
  if(i<34)add.run(t,t+5,model.version,1,+(i!==0),i===0?'filter':'selected','{}')
}
const reportMonth=await archive(historyDB,'2026-12',dec+35*3600)
assert.equal(reportMonth.rows.length,34)
assert.equal(reportMonth.rows[0].outcome,'hit')
assert.equal(reportMonth.rows[0].cleared,true)
assert.equal(reportMonth.rows.at(-1).outcome,'skip')
assert.equal(reportMonth.rows.at(-1).side,null)
assert.equal(reportMonth.rows.at(-1).slot,dec)
assert.match(archiveCSV(reportMonth),/\.523Z/)
assert.equal(archiveCSV(reportMonth).trim().split('\r\n').length,35)
assert.ok(archiveCSV(reportMonth).trim().split('\r\n').every(line=>line.split(',').length===19))
mem.close()
assert.equal(evidence.hours,combined.n)
for(const k of ['base','trained','duo','joint']){
  const x=evidence.profiles.combined[k],y=combined.strategies[k]
  for(const field of ['n','hits','above','up'])assert.equal(x[field],y[field])
  assert.equal(x.n,evidence.blocks.release[k].n+evidence.blocks.without[k].n)
}
for(const [k,x] of Object.entries(evidence.profiles.combined)){
  assert.ok(x.hits<=x.n&&x.above<=x.hits&&x.balanced>=0&&x.balanced<=1)
  assert.equal(x.n,Object.values(evidence.years).reduce((n,year)=>n+year[k].n,0))
}
for(const x of Object.values(evidence.events))assert.ok(x.hours>=x.eligible&&x.controlHours>100&&x.median>0)
console.log('OK calendar, uncapped monthly evidence, paired endpoints and model quality')

import {researchInputs,reviewCall} from './research.mjs'
import {evaluateReview,reviewCSV} from './review-ledger.mjs'
import reviewer,{study as delayedStudy} from './review-weights.mjs'
const fixtures=JSON.parse(readFileSync(new URL('./evidence/review-cases.json',import.meta.url)))
for(const [[slot,tape,spread],expected] of fixtures){
  const tech=rate(technical,inputs(slot,tape),{side:1,selected:false})
  const actual=reviewCall(reviewer,researchInputs(slot,tape,spread),tech.p)
  for(const field of ['score','p'])assert.ok(Math.abs(actual[field]-expected[field])<1e-10)
  for(const field of ['opponent','direction','accepted','version','conflict'])assert.equal(actual[field],expected[field])
  assert.equal(researchInputs(slot,tape.slice(1),spread),null)
  assert.equal(researchInputs(slot,tape,4.01),null)
  assert.equal(researchInputs(slot+300,tape,spread),null)
  assert.equal(reviewCall(reviewer,researchInputs(slot,tape,spread),null),null)
}
const mainStudy=delayedStudy.periods.all
assert.equal(mainStudy.n,553)
assert.equal(mainStudy.hits,278)
assert.equal(mainStudy.technical,280)
assert.equal(mainStudy.hours,mainStudy.allN+mainStudy.missing+mainStudy.flat)
const accepted=fixtures.find(f=>f[1].accepted)[1]
const rejected=fixtures.find(f=>!f[1].accepted)[1]
const item={slot:dec,issued:dec+30,startStamp:dec+330,startBid:100,startAsk:100.25,finishStamp:dec+3931,
  finishBid:100+accepted.direction,finishAsk:100.25+accepted.direction,review:JSON.stringify(accepted)}
assert.equal(evaluateReview([{...item,review:null}],dec+4000).logged,0)
assert.equal(evaluateReview([{...item,review:JSON.stringify({...accepted,accepted:false})}],dec+4000).logged,0)
assert.equal(evaluateReview([{...item,startStamp:dec+10}],dec+4000).missing,1)
assert.equal(evaluateReview([item],dec+3930).pending,1)
const summary=evaluateReview([item,{...item,review:JSON.stringify(rejected)}],dec+3950)
assert.deepEqual([summary.logged,summary.accepted,summary.n,summary.hits,summary.above],[2,1,1,1,1])
assert.equal(summary.technical,accepted.conflict?0:1)
assert.equal(reviewCSV(summary).trim().split('\r\n').length,3)
assert.ok(reviewCSV(summary).includes('descartada'))
const storage=new DatabaseSync(':memory:')
storage.exec(readFileSync(new URL('./schema.sql',import.meta.url),'utf8'))
const api={prepare:sql=>({bind:(...args)=>({all:()=>({results:storage.prepare(sql).all(...args)})})})}
storage.prepare('INSERT INTO spot_h1_calls VALUES(?,?,?,?,?,?,?)').run(dec,dec+30,model.version,'filter',1,0,JSON.stringify({review:accepted}))
const addPrice=storage.prepare('INSERT INTO spot_h1_ticks VALUES(?,?,?,?,?)')
addPrice.run(dec+300,item.startStamp,dec+330,item.startBid,item.startAsk)
addPrice.run(dec+3900,item.finishStamp,dec+3931,item.finishBid,item.finishAsk)
const monthly=await archive(api,'2026-12',dec+4100,true)
assert.match(monthly,/acierto,acierto,si/)
assert.match(monthly,/100,100.25/)
const url='https://smc.utalabs.tech/mesa/spot/revision.csv?mes='
assert.equal((await handler.fetch(new Request(url+'1930-01'),{HISTORY:api})).status,400)
const liveMonth=new Date((Date.now()-18000000)).toISOString().slice(0,7)
const f=await handler.fetch(new Request(url+liveMonth),{HISTORY:api})
assert.equal(f.status,200)
assert.match(f.headers.get('content-type'),/^text\/csv/)
storage.close()
console.log('Verified XAU research parity, abstentions, delayed quotes, separate counters and monthly CSV.')
