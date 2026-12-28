import test from 'node:test'
import assert from 'node:assert/strict'
import {research as e} from './evidence.mjs'
import model from './weights.mjs'
import {panel10} from './panel.mjs'
import {prior} from '../leverage/entry-evidence.mjs'
import {scores} from './metrics.mjs'
test('Two disjoint samples and all calibration predictions reproduced',()=>{
  assert.deepEqual(e.parity,{checked:model.calibration,error:0,errors:0})
  for(const [period,n] of [['long',19279],['recent',1248]]){
    for(const target of ['up','win']){
      const group=e[period+'_'+target]
      for(const predictor of ['basic','fixed','online','mix','constant']){
        const r=group[predictor]
        assert(r.n===n&&r.hits>=0&&r.hits<=n&&r.brier>0&&r.brier<1)
      }
      assert.equal(group.basic.brier,e['groups_'+target].reduced[period])
      assert.equal(Object.keys(e['groups_'+target]).length,8)
    }
  }
  assert(e.long_up.intervals.online[1]>0)
  assert(e.long_win.intervals.online[1]<0)
  assert(e.recent_win.intervals.online[1]>0)
})
test('Paper results compound by month, never combine samples, agree with V9 and expose regression',()=>{
  for(const period of ['long','recent']){
    const base=prior[period].flat5,stats=e[period+'_trades']
    assert.equal(stats.v9.n,base.n)
    assert.equal(stats.v9.wins,base.wins)
    for(const rule of Object.keys(stats)){
      const m=e[period+'_months'][rule],r=stats[rule]
      assert.equal(m.length,period==='long'?22:2)
      assert(Math.abs(m.reduce((a,b)=>a*(1+b/100),100)-100-r.profit)<1e-6)
      assert(r.n<=base.n&&r.wins<=base.wins&&r.stress<=r.profit)
      if(rule==='v9')m.forEach((v,i)=>assert(Math.abs(v-base.calendar[i])<1e-6))
    }
  }
  assert.equal(e.long_trades.v9.n-e.long_trades.probability.n,2)
  assert.equal(e.long_trades.probability.wins,e.long_trades.v9.wins)
  assert.equal(e.recent_trades.probability.profit,e.recent_trades.v9.profit)
  assert(e.recent_trades.committee.profit<e.recent_trades.v9.profit)
  assert(e.swiss.cross.up.cross.hits<e.swiss.cross.up.online.hits)
})
test('Do not display stale forecasts, hypothetical gains as realized cash, or artificial zero scores',()=>{
  const r={live:{current:false,last:0,points:0,forecast:null},scores:scores([],['basic','fixed','online','mix']),
    gap:0,closed:0,pending:0,missing:0,paired:scores([],['online','cross']),purchases:{closed:0,pending:0,missing:0}}
  const panel=panel10(r)
  assert(!/NaN|undefined|Infinity|Pronóstico del/.test(panel))
  for(const value of ['51,79 %','14 / 22','13 / 22','En simulación','0 / 49','+$12,19','+$11,87','+$0,19'])assert(panel.includes(value))
  assert.equal((panel.match(/<details>/g)??[]).length,5)
  assert(panel10(null).includes('temporalmente no disponible'))
})
import {direction,confidence,cutoffs} from './select.mjs'
import {selection} from './selection.mjs'
test('No confidence inflation from omitted cases. Boundaries are inclusive and neutral cases are explicit',()=>{
  assert.equal(direction(.45),0);assert.equal(direction(.55),1)
  assert.equal(direction(.50),null);assert.equal(direction(.5499),null)
  assert.throws(()=>direction(NaN));assert.throws(()=>direction(.5,.80))
  const vals=confidence([.49,.55,.61,.39].map((v,i)=>({up:{online:v,basic:.5},y:{up:i%2}})))
  assert.equal(vals[0].n,4);assert.equal(vals[2].n,3)
  assert.equal(vals[2].coverage,.75);assert.equal(vals[4].coverage,.5)
  for(const k of ['long','recent']){
    const r=selection[k]
    assert.equal(r[0].n,e[k+'_up'].online.n)
    assert.equal(r[0].hits,e[k+'_up'].online.hits)
    assert.deepEqual(r.map(v=>v.cut),cutoffs)
    for(const [i,v] of r.entries()){
      assert(v.hits<=v.n&&v.yes<=v.n&&v.basic<=v.n)
      assert(v.n<=r[i?i-1:0].n)
      assert(Math.abs(v.coverage-v.n/r[0].n)<1e-8)
    }
  }
})
