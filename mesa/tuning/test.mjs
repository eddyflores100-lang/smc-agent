import assert from 'node:assert/strict'
import test from 'node:test'
import {features,eligible,quoteOK} from './features.mjs'
import {estimate,review} from './inference.mjs'
import models from './weights.mjs'
import lag from './lag.mjs'
import risk from './risk.mjs'

const t=Date.parse('2026-12-21T13:00:00Z')/1000
const tape=Array.from({length:49},(_,i)=>{
  const slot=t+(i-48)*300, bid=3000+i*.043+.24*Math.sin(i*.25)
  return {slot,stamp:slot+.2,received:slot+1,bid,ask:bid+.18}
})
test('no stale, non-numeric, missing, crossed or future input',()=>{
  assert.equal(features(t,tape,t+3).length,95)
  for(const changes of [{slot:t-300},{stamp:t+20},{received:t+12},{ask:0},{bid:NaN},{stamp:t-36},{received:t+78}]){
    const a=tape.slice()
    a[48]={...a[48],...changes}
    assert.equal(features(t,a,t+3),null)
  }
  const sparse=tape.slice()
  delete sparse[20]
  assert.equal(features(t,sparse,t+3),null)
  assert.equal(features(t,tape,t+91),null)
  assert.equal(features(t,tape.concat(tape[48]),t+3),null)
  assert.equal(quoteOK(null,t,t+3),false)
  assert(!eligible(t+1800,60)&&eligible(t+1800,30)&&!eligible(t+5*86400,30))
})
test('fixed fits have separate cutoffs and cannot use the test window',()=>{
  const x=features(t,tape,t+5)
  for(const m of [...Object.values(models),lag,risk]){
    assert(m.latest+90<Date.UTC(2024,0,1)/1000)
    assert(m.gateLast+90<Date.UTC(2025,0,1)/1000)
    const f=m===risk?review:estimate
    const a=f(m,x,.533)
    assert(a.p>0&&a.p+a.flat<1&&[-1,0,1].includes(a.side))
    assert.equal(a.selected,a.side!==0&&a.edge>=m.cut)
    assert.deepEqual(f(m,x,.533),a)
    assert.equal(f(m,[...x,10],.5),null)
    if(m===risk||m===lag)assert.equal(f(m,x),null)
  }
  assert.equal(review(risk,x,.47).side,-1)
  assert.equal(review(risk,x,.52).side,1)
  assert.equal(review(risk,x,.50).selected,false)
})
