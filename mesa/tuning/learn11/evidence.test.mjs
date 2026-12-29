import assert from 'node:assert/strict'
import test from 'node:test'
import {research} from '../learn10/evidence.mjs'
import {study} from './results.mjs'
import {panel11} from './panel.mjs'
test('Pinned V10 reproduces count, hits, Brier, simulated costs and drawdown on both old periods',()=>{
  for(const period of ['long','recent']){
    for(const key of ['up','win']){
      const v=study[period+'_'+key].v10,reference=research[period+'_'+key].online
      for(const k of ['n','hits','brier'])assert.equal(v[k],reference[k])
    }
    const cash=study[period+'_cash'].v10,ref=research[period+'_trades'].probability
    for(const key of ['n','wins','profit','dd','stress'])assert.equal(cash[key],ref[key])
  }
})
test('Every excluded outcome remains visible and selective accuracy never substitutes for total accuracy',()=>{
  for(const period of ['long','recent','december']){
    const all=study[period+'_up'].v10,{accepted,abstained}=study[period+'_guard']
    assert.equal(accepted.n+abstained.n,all.n)
    assert.equal(accepted.hits+abstained.hits,all.hits)
    const s=study[period+'_segments']
    assert.equal(s.bull.n+s.bear.n+s.range.n,all.n)
    const active=study[period+'_up'].active,control=study[period+'_up'].control
    assert.equal(active.hits-active.refHits,control.hits-all.hits)
  }
  assert.equal(study.long_guard.accepted.hits,48)
  assert.equal(study.long_guard.accepted.n,88)
  assert.equal(study.december_up.v10.n,138)
  assert.equal(study.december_up.v10.hits,75)
  assert.equal(study.december_up.control.hits,71)
  assert.equal(study.december_cash.v9.n,0)
  assert(study.long_cash.regime.profit>study.long_cash.v10.profit)
  assert(study.recent_cash.regime.profit<study.recent_cash.v10.profit)
  assert.equal(study.replay.up.v10.hits,31)
  assert.equal(study.replay.up.ar.hits,37)
  assert(!/NaN|undefined|Infinity/.test(panel11(null)))
})
