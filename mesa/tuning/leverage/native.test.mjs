import {test} from 'node:test'
import assert from 'node:assert/strict'
import {plan,replay,defaults} from './native.mjs'
const t=1800000000
const buy=(slot=t,end=100.2)=>({slot,action:'take',score:5,n:20,ask:100,bids:[99.99,100,100,100,100,100,end]})
const prior=Array.from({length:16},(_,i)=>({slot:t-3600*(16-i),netBP:10,moveBP:11,returnBP:20}))
const near=(a,b)=>assert(Math.abs(a-b)<1e-7)
test('automatic 2x on $100, compounding, fees and unit control',()=>{
  const a=buy(),b=buy(t+3600)
  const gain=.002-.0001-.08/17520
  const {result:r}=replay([a,b])
  near(r.balance,100*(1+2*gain)**2)
  near(replay([a,b],defaults,true).result.balance,100*(1+gain)**2)
  assert.deepEqual(r.sizes,{2:2})
  assert.equal(replay([{...a,action:'skip'}]).result.trades,0)
})
test('ignore late outcomes, execution quotes and expired history when sizing',()=>{
  const p=plan(buy(),prior)
  assert.equal(p.x,5)
  assert.equal(p.stopBP,20)
  assert.deepEqual(plan(buy(t,1),[...prior,{slot:t-2190,returnBP:-9999},{slot:t+1800}]),p)
  assert.equal(plan(buy(t+91*86400),prior).x,2)
  assert.equal(plan({...buy(),action:'warmup'},prior).x,2)
  assert.equal(plan({...buy(),score:1},prior).x,3)
  assert.equal(plan(buy(),prior.map(v=>({...v,netBP:-2,returnBP:-4}))).x,1)
  assert.equal(plan(buy(),prior.map(v=>({...v,netBP:-2,returnBP:0}))).reason,'weak')
})
test('a gap fills at the observed price, then reduces only mature exposure',()=>{
  const a=buy()
  a.bids[1]=98
  const {history:h,result:r}=replay([a,buy(t+1800),buy(t+7200)])
  assert.equal(h[0].exit,'stop')
  assert.equal(h[0].minutes,5)
  assert.equal(h[1].x,2)
  assert.equal(r.exits.stop,1)
  near(r.worst,-4-.02-200*.08*5/(365*1440))
  assert.equal(plan(buy(t+3600),h).x,1)
  assert.equal(r.ddPct>4,true)
})
test('targets settle once, forced margin has priority and insolvency halts',()=>{
  const a=buy()
  a.bids[2]=101;a.bids[3]=1
  const r=replay([a]).result
  assert.equal(r.exits.target,1)
  near(r.finance,200*.08*10/(365*1440))
  a.bids[2]=1
  const gap=replay([a,buy(t+3600)]).result
  assert.deepEqual([gap.forced,gap.denied],[1,1])
  assert.equal(replay([a],{...defaults,marginRate:.6}).result.denied,1)
})
test('reject corrupted and overlapping trades',()=>{
  assert.throws(()=>replay([buy(),buy()]))
  assert.throws(()=>replay([buy(t,NaN)]))
  assert.throws(()=>replay([{...buy(),bids:new Array(7)}]))
  assert.throws(()=>replay([],{...defaults,annualRate:-1}))
})
import {paperAccount} from './native.mjs'
import {experiments} from './native-evidence.mjs'
import {historical} from './evidence.mjs'
test('default is always 2x with unmodified exits, never promoted from failed experiment',()=>{
  const a=buy()
  a.bids[2]=98
  const record=paperAccount([a],[buy(t+3600)])
  assert.equal(record.mode,'paper')
  assert.equal(record.account.policy,'2')
  assert.equal(record.plans[0].x,2)
  assert.equal(record.plans[0].experiment.x,1)
  assert.ok(record.account.profit>0&&record.candidate.profit<0)
  assert.equal(paperAccount([]).account.balance,100)
  assert.equal(paperAccount([],[],true).account,null)
  assert.deepEqual(paperAccount([],[{...a,action:'skip'}]).plans,[])
})
test('compare same counts, costs and exits to a matched unit account',()=>{
  for(const n of ['long','extension'])for(const k of ['standard','expensive','gap']){
    const [trial,control]=experiments[n][k]
    assert.deepEqual(trial.exits,control.exits)
    assert.equal(trial.trades,historical[n][k][2].trades)
    assert.equal(trial.trades,Object.values(trial.sizes).reduce((a,v)=>a+v))
    assert.equal(trial.wins,control.wins)
    near(trial.balance-100,trial.profit)
  }
})
import {leveragePanel} from './panel.mjs'
test('render $100 accounts, distinguish zero trades from missing quotes',()=>{
  const html=leveragePanel({paper:paperAccount([]),pending:0,complete:0})
  assert.match(html,/2× por defecto/)
  assert.match(html,/107[,.]90/)
  assert.match(html,/99[,.]29/)
  assert.match(html,/Aún no hay compras cerradas/)
  assert.match(leveragePanel({paper:paperAccount([],[],true),missing:1}),/Cálculo suspendido/)
  assert.match(leveragePanel(null),/Seguimiento no disponible/)
})
