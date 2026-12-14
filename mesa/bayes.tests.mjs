import {strict as assert} from 'node:assert'
import {forecast} from './model.mjs'
import {bayesTrial,bayesRecord} from './bayes.mjs'
import {learn} from './compare.mjs'
import {scores,replay,dayInterval} from './replay.mjs'
const start=1789394400
const input=Array.from({length:420},(_,i)=>({time:start+3600*i,close:100+Math.sin(i*.91)+i/999}))
const bars=input.map(b=>[b.time,b.close])
const path=bayesTrial(bars)
assert.deepEqual(bayesTrial(bars.slice(0,120)),path.slice(0,120))
assert.equal(path[20].parts[2].p,.5)
assert.equal(path[20].parts[2].n,0)
assert(path.filter(Boolean).every(x=>x.p>0&&x.p<1&&x.weight>=.1&&x.weight<=1))
const gap=bayesTrial(bars.filter((_,i)=>i!==80))
assert.equal(gap[80],null)
assert.equal(gap[81],null)
const now=start+420*3600
const m=forecast(input,now)
assert.equal(m.bayesTest.count,m.stats.count)
assert.equal(forecast(input,now+3600).bayes,null)
const obs={...m,bars:input,trend:{dir:1},live:true}
const ledger=learn([],obs,now+360)
assert.equal(ledger[0].bayes,m.bayes.p)
assert.equal(bayesRecord(ledger).settled,0)
assert.equal(bayesRecord([{...ledger[0],bayesV:undefined}]).logged,0)
const resolved=learn(ledger,{...obs,live:false,bars:[{time:now,close:m.price+1}]},now+3601)
assert.equal(bayesRecord(resolved).settled,1)
assert.equal(bayesRecord([{...resolved[0],smc:.5}]).count,0)
assert.equal(bayesRecord([{...resolved[0],result:0}]).count,0)
const rows=replay(input)
assert.equal(rows.length,new Set(rows.map(r=>r.at)).size)
assert.equal(scores(rows).n,rows.length)
assert.deepEqual(dayInterval(rows),dayInterval([...rows].reverse()))
const tail=replay(input.map((b,i)=>i===419?{...b,close:200}:b))
assert.deepEqual(rows.map(r=>r.bayes),tail.map(r=>r.bayes))
assert.equal(scores(rows.slice(-96)).bayes.correct,m.bayesTest.hits)
