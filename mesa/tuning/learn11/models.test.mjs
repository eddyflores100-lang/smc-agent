import test from 'node:test'
import assert from 'node:assert/strict'
import {DAY,epoch,train,features11,candidates} from './models.mjs'
import {judge,compare,pastOnly,progress} from './gate.mjs'
import {balance,safeguard} from './bias.mjs'
import {contextModel,snapshot} from './context.mjs'
import {readiness} from './monitor.mjs'
const day=Date.UTC(2026,11,29)/1000
const x=Array(32).fill(.2);x[9]=4;x[16]=.35
const point=(v,i=0)=>features11(x.with(6,v).with(17,v),Array.from({length:12},(_,k)=>Math.sin(k+.1*i)))
const data=Array.from({length:120},(_,i)=>({slot:day-(121-i)*1800,z:point(i%3-1,i),y:{up:+(i%3===0),win:+(i%4===1)}}))
const base={up:{online:.51},win:{online:.4}}
test('Regimes require agreement between speed, efficiency and position against the adaptive mean',()=>{
  assert.equal(point(1).regime,'bull');assert.equal(point(-1).regime,'bear')
  assert.equal(point(.1).regime,'range')
  assert.equal(features11(x.with(6,2).with(17,-2),Array(12).fill(0)).regime,'range')
  assert.throws(()=>features11(x,[]))
  assert.throws(()=>features11(x,Array(12).fill(NaN)))
})
test('All V11 weights refit using the last ten days. No future labels or stale reuse',()=>{
  const model=train(day,data)
  assert.deepEqual(Object.values(model.groups).map(v=>v.n),[40,40,40])
  assert.equal(model.neural.layer.length,6)
  assert.deepEqual(train(day,[{slot:day-11*DAY},...data,{slot:day-1800},{slot:day},{slot:day+1800}]),model)
  assert.throws(()=>train(day,[...data,data.at(-1)]))
  assert.throws(()=>train(day+3600,data))
  assert.throws(()=>candidates(day+DAY,model,point(1),base))
  assert.throws(()=>candidates(day,{...model,last:day-1800},point(1),base))
  const changed=train(day,data.map(r=>({...r,y:{up:1-r.y.up,win:1-r.y.win}})))
  assert.notDeepEqual(changed.neural.layer,model.neural.layer)
  assert.notDeepEqual(changed.groups.bear.model.up,model.groups.bear.model.up)
  const out=candidates(day,model,point(-1),base)
  for(const p of Object.values(out))assert(p.up>0&&p.up<1&&p.win>0&&p.win<1)
  assert.deepEqual(Object.keys(candidates(day,train(day,data.slice(0,59)),point(1),base)),['v10'])
  assert.equal(epoch(day+45000),day)
})
function history(n,success=true){
  return Array.from({length:n},(_,i)=>{
    const y=i%2,v=(!!y===success) ? .85 : .15
    const a={up:v,win:v}
    return {slot:day-(n+1-i)*1800,y:{up:y,win:y},p:{v10:{up:.51,win:.42},regime:a,control:a}}
  })
}
test('Reject stale or duplicate outcomes, suspend regressions and keep grading for later recovery',()=>{
  const ok=history(90),bad=history(90,false),p=ok.at(-1).p
  assert.equal(judge(day,p,ok).up.leader,'regime')
  assert.equal(judge(day,p,bad).up.status.regime,'paused')
  assert.equal(judge(day,p,bad).up.leader,null)
  assert.deepEqual(judge(day,p,bad).choice,p.v10)
  assert.equal(judge(day,p,ok.slice(0,47)).up.status.regime,'waiting')
  assert.deepEqual(pastOnly(day,[{slot:day-15*DAY},...ok,{slot:day-1800},{slot:day}]),ok)
  assert.throws(()=>pastOnly(day,[...ok,ok.at(-1)]))
  assert.equal(judge(day,p,ok).win.status.macro,'unavailable')
  assert.equal(judge(day,p,[...history(120,false).slice(0,30),...ok]).up.leader,'regime')
})
test('Goal cannot be cleared by a tiny sample, biased rule or majority shortcut',()=>{
  assert.equal(progress({n:0}).rate,null)
  assert.equal(readiness(day,history(10)).ok,false)
  assert.equal(readiness(day,history(110)).ok,true)
  assert.equal(readiness(day,history(110,false)).ok,false)
  const a=history(120)
  for(const r of a){r.y.up=1;r.p.control.up=.8}
  const test=compare(a,'up','control')
  assert.equal(test.hits,120);assert(!progress(test).verified)
  assert.equal(balance(compare(history(70),'up','v10')),'bias')
  assert.equal(safeguard(day,history(70),{up:.61}).eligible,false)
  assert.equal(safeguard(day,history(10),{up:.61}).state,'waiting')
})
test('Time, freshness and publication lag are enforced by individual source, even when a cache refresh is new',()=>{
  const macro={created:day,columns:['USD','USDValid','TNX','TNXValid','DFII10','DFII10Valid'],x:[.01,1,.08,1,.04,1],
    sources:{USD:{day:'2026-12-24',value:100},TNX:{day:'2026-12-27',value:4},DFII10:{day:'2026-12-24',value:2}}}
  const news={created:day-1000,markets:{XAUUSD:{sentiment:-.3,n:12}}}
  const cur=snapshot(day,macro,news)
  assert.equal(cur.usd,null);assert.equal(cur.real,.16);assert.equal(cur.ten,.32);assert.equal(cur.news,-.3)
  assert.equal(snapshot(day,{...macro,created:day+1},news).real,null)
  assert.equal(snapshot(day+DAY,macro,news).news,null)
  assert.equal(snapshot(day,null,{...news,created:day+1}).news,null)
  assert.equal(snapshot(day,{...macro,x:macro.x.with(3,0)},null).ten,null)
  macro.sources.DFII10.day='2026-12-28'
  assert.equal(snapshot(day,macro,news).real,null)
})
test('Repeated news is one observation and macro adjustment cannot exceed three points',()=>{
  const old=history(120)
  const curr={news:1,dates:{news:day}},base={up:.51,win:.39}
  for(const r of old)r.ctx={news:.3,dates:{news:day-4*DAY}}
  assert.equal(contextModel(day,curr,base,old).forecast,null)
  const many=[]
  for(let i=0;i<10;i++)for(let j=0;j<6;j++){
    const age=day-(11-i)*DAY,k=i%2
    many.push({slot:age+j*1800,ctx:{news:k?1:-1,dates:{news:age}},p:{v10:base},y:{up:k,win:k}})
  }
  const out=contextModel(day,curr,base,many)
  assert.deepEqual(out.used,['news'])
  assert(Math.abs(out.forecast.up-.54)<1e-9)
  assert.deepEqual(contextModel(day,curr,base,[...many,{slot:day-1800}]),out)
})
