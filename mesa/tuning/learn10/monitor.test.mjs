import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {capture,reportShadow} from '../shadow.mjs'
import {consecutive,record10,report10,settled} from './monitor.mjs'
import {inputs,names,target} from './features.mjs'
import {relative,cross} from './cross.mjs'
import {specialist} from './specialist.mjs'
import {frozen,forecast,filters,residual} from './predict.mjs'
import {pool,losses} from './pool.mjs'
import {metrics} from './metrics.mjs'
import model from './weights.mjs'
const t=Date.parse('2026-12-21T13:00:00Z')/1000
const event={scheduledTime:t*1000,cron:'*/5 * * * *'}
function quote(i){
  const slot=t+i*300,bid=3010-i*.105+.15*Math.sin(i*.13)
  return {slot,stamp:slot+.125,received:slot+1,bid,ask:bid+.20}
}
const tape=Array.from({length:49},(_,i)=>quote(i-48)),x=inputs(t,tape,t+4).x
const close=(a,b,eps=1e-10)=>assert(Math.abs(a-b)<eps,a+' vs '+b)
function fixture(){
  const s=new DatabaseSync(':memory:')
  for(const path of ['../../schema.sql','../shadow.sql','../paper30.sql'])
    s.exec(readFileSync(new URL(path,import.meta.url),'utf8'))
  s.exec('CREATE TABLE IF NOT EXISTS flow_ticks(version TEXT,pair TEXT,slot INTEGER,bid REAL,ask REAL,stamp REAL,issued INTEGER)')
  const db={prepare:q=>({bind:(...b)=>({all:()=>({results:s.prepare(q).all(...b)}),run:()=>s.prepare(q).run(...b),q})}),
    batch:a=>a.map(q=>q.q.startsWith('SELECT')?q.all():q.run())}
  const fill=(i,j)=>{for(let k=i;k<=j;k++){
    const q=quote(k)
    s.prepare('INSERT INTO spot_h1_ticks VALUES(?,?,?,?,?)').run(q.slot,q.stamp,q.received,q.bid,q.ask)
  }}
  const put=(i=0,buy=true)=>{
    const at=t+i*300
    s.prepare("INSERT INTO xau_shadow_v1 VALUES('xau-shadow-1',?,?,30,0,'filtered',1,.5,.5)").run(at,at+2)
    if(buy){
      s.prepare("INSERT INTO xau_buy_v3 VALUES(?,?,'keep')").run(at,at+2)
      s.prepare("INSERT INTO xau_adapt_v5 VALUES(?,?,?,1,0,NULL,'warmup')").run(at,at+2,at+3)
    }
  }
  return {db,s,fill,put}
}
test('Only 49 chronological, fresh and complete quotes can produce the 32 features',()=>{
  assert.equal(names.length,32)
  assert(x.every(Number.isFinite))
  close(x[11],0);close(x[16],1)
  assert(x[17]<0)
  assert.equal(inputs(t,tape,t),null)
  assert.equal(inputs(t,tape.slice(1),t+7),null)
  assert.equal(inputs(t,[...tape,quote(1)],t+5),null)
  assert.equal(inputs(t,tape.with(20,quote(-29)),t+5),null)
  assert.equal(inputs(t,tape.with(48,{...quote(0),received:t+15}),t+5),null)
  assert.equal(inputs(t,tape.map(q=>({...q,ask:q.bid+1.5})),t+4),null)
  assert.equal(consecutive(t,tape.with(30,null),t+4),18)
  assert.equal(consecutive(t,[],t+4),0)
})
test('Frozen training boundary, both model outputs, input domain and exact threshold votes',()=>{
  assert(model.lastTrain+2190<Date.UTC(2024,0,1)/1000)
  assert(model.lastCal+2190<Date.UTC(2025,0,1)/1000)
  assert.equal(model.train,42773);assert.equal(model.calibration,11188)
  assert.throws(()=>forecast(model.lastCal,x,[]));assert.throws(()=>frozen(x.with(0,48)))
  assert.throws(()=>frozen(x.with(15,NaN)))
  const f=forecast(t,x,[])
  for(const k of ['up','win']){
    assert(f[k].online>0&&f[k].online<1)
    assert.equal(f[k].fixed,f[k].online)
    assert.equal(model[k].trees.length,40)
  }
  const favorable={win:{online:1},up:{online:1}}
  assert(!filters(x.with(25,model.risk75+.1),favorable).committee)
  assert(filters(x.with(25,model.risk75),favorable).committee)
})
test('A higher mid-price can still lose money against the spread, fee and funding',()=>{
  const q={bid:1999.9,ask:2000},b={bid:2000.1,ask:2000.2}
  assert.equal(target(q,b).up,1);assert.equal(target(q,b).win,0)
  close(target(q,b).net,.5-1-.08*10000/17520)
  assert.equal(target(q,q).up,0)
  assert.equal(target(q,null),null)
})
test('Updates wait for 30 settled labels, ignore pending results, expire, cap and reject duplicates',()=>{
  const f=forecast(t,x,[])
  const past=Array.from({length:31},(_,i)=>residual(t-(32-i)*1800,f,{up:1,win:0}))
  assert.equal(forecast(t,x,past.slice(-29)).up.online,f.up.fixed)
  const result=forecast(t,x,past)
  close(result.up.online-f.up.fixed,.05);close(result.win.online-f.win.fixed,-.05)
  assert.deepEqual(forecast(t,x,[{slot:t-22*86400},...past,{slot:t-1800},{slot:t+5}]),result)
  assert.throws(()=>forecast(t,x,[...past,past.at(-1)]))
  assert.equal(specialist(t,.55,[{slot:t-1800,win:1}]).p,.55)
  const h=Array.from({length:90},(_,i)=>({slot:t-(92-i)*1800,win:-.8}))
  assert.deepEqual(specialist(t,.5,h),{n:60,p:.38})
})
test('Loss-weighted forecasts adapt independently and ignore unknown future errors',()=>{
  const h={basic:.75,fixed:.6,online:.25},f={up:h,win:h}
  const a=pool(t,f,[]);close(a.up.p,(.75+.6+.25)/3)
  const history=Array.from({length:40},(_,i)=>({slot:t-(42-i)*1800,loss:losses(f,{up:1,win:0})}))
  const b=pool(t,f,history)
  assert(b.up.p>.7&&b.win.p<.3)
  close(b.win.weights.reduce((s,v)=>s+v),1)
  assert.deepEqual(pool(t,f,[...history,{slot:t-1800,loss:null}]),b)
  assert.throws(()=>pool(t,f,[...history,history.at(-1)]))
  assert.equal(metrics([],'up','mix').brier,null)
})
test('PAXG discrepancies need timely observations and 60 past pairs, never change the core forecast',()=>{
  const p=[tape[42],tape[48]]
  const q=p.map(v=>({...v,issued:v.received}))
  assert.equal(relative(t,t+1,p,q),0)
  assert.equal(relative(t,t,p,q),null);assert.equal(relative(t,t+1,p,q.slice(1)),null)
  assert.equal(relative(t,t+1,p,q.with(0,{...q[0],stamp:q[0].stamp-65})),null)
  const hist=Array.from({length:60},(_,i)=>({slot:t-(61-i)*1800,change:i%2?5:-5,up:i%2?-.3:.3,win:.1}))
  const f=forecast(t,x,[]),saved=structuredClone(f)
  assert(!cross(t,f,null,hist).active)
  assert(!cross(t,f,5,hist.slice(1)).active)
  assert(cross(t,f,5,hist).up<f.up.online)
  assert.deepEqual(f,saved)
})
test('Collector records once before entry and grades a forecast even without a V9 buy',async()=>{
  const {db,s,fill}=fixture()
  fill(-48,0)
  await capture(db,event,()=>t+4)
  const get=()=>s.prepare('SELECT * FROM xau_forecast_v10').get()
  const before=get();assert.equal(before.points,49)
  assert.equal(before.v9,0);assert.equal(JSON.parse(before.payload).n,0)
  await capture(db,event,()=>t+44)
  assert.deepEqual(get(),before)
  fill(1,7)
  let r=await report10(db,t+2189)
  assert.equal(r.pending,1);assert.equal(r.closed,0)
  r=(await reportShadow(db,t+2190)).probability
  assert.equal(r.closed,1);assert.equal(r.scores.win.online.n,1)
  assert.equal(r.scores.win.mix.n,1);assert.equal(r.signals.online.n,0)
  assert.equal(r.live.current,false)
  assert(!JSON.stringify(r).includes('"payload"'))
  assert.equal(r.purchases.selected,0)
})
test('A gap or rejected write has no score and cannot be backfilled from a late capture',async()=>{
  const {db,fill}=fixture()
  fill(-32,0);await capture(db,event,()=>t+3)
  const stats=await report10(db,t+4)
  assert.equal(stats.live.points,33);assert.equal(stats.gap,1);assert(!stats.live.valid)
  fill(-48,-33)
  await capture(db,event,()=>t+10)
  const r=await report10(db,t+2200);assert.equal(r.gap,1);assert.equal(r.closed,0)
  assert.equal(r.live.points,0)
  const another=fixture()
  another.put()
  await record10(another.db,t,t+2,tape,t+1,()=>t+91)
  await record10(another.db,t,t+5,tape,t+1,()=>t+6)
  assert.equal((await report10(another.db,t+11)).checked,0)
})
test('V9 paper account needs all seven marks while probability grading needs both ends',async()=>{
  const {db,fill,put,s}=fixture()
  fill(-48,7);put()
  await record10(db,t,t+2,tape,t+1,()=>t+4)
  let r=await report10(db,t+2189)
  assert.equal(r.purchases.pending,1);assert.equal(r.purchases.accounts,null)
  r=await report10(db,t+2190)
  assert.equal(r.purchases.closed,1);assert.equal(r.signals.special.n,1)
  assert.equal(r.purchases.accounts.v9.trades,1)
  close(r.purchases.accounts.v9.profit,target(quote(1),quote(7)).net*.02)
  s.prepare('DELETE FROM spot_h1_ticks WHERE slot=?').run(t+900)
  r=await report10(db,t+2200)
  assert.equal(r.closed,1);assert.equal(r.purchases.missing,1);assert.equal(r.purchases.accounts,null)
  s.prepare('DELETE FROM spot_h1_ticks WHERE slot=?').run(t+2100)
  r=await report10(db,t+2200);assert.equal(r.closed,0);assert.equal(r.missing,1)
  assert.equal(settled({slot:t,payload:'{}',issued:t+1},t+2190),'missing')
})
test('Next half-hour cannot learn a trade before close even with future rows already in storage',async()=>{
  const {db,fill,put}=fixture()
  fill(-48,19)
  for(const i of [0,6,12]){
    const at=t+300*i
    put(i)
    await record10(db,at,at+2,tape.map((_,j)=>quote(j-48+i)),at+1,()=>at+4)
    const report=await report10(db,at+10)
    assert.equal(report.live.forecast.n,i===12?1:0)
    assert.equal(report.live.forecast.special.n,i===12?1:0)
    assert.equal(report.live.points,49)
  }
})
