import test from 'node:test'
import assert from 'node:assert/strict'
import model from './model.mjs'
import {session} from './session.mjs'
const t=Date.UTC(2026,2,8,7)/1000
const x=Array(95).fill(0)
test('Reject misaligned or invalid data',()=>{
  for(const bad of [x.slice(1),[NaN,...x.slice(1)],null])assert.equal(session(t,bad),null)
  assert.equal(session(t+300,x),null)
})
test('Frozen before 2025. Require agreement even around DST changes',()=>{
  assert(model.frozen<Date.UTC(2025,0,1)/1000)
  let strong=0
  for(let i=-96;i<=96;i++){
    const slot=t+1800*i
    const value=session(slot,x)
    const {side,raw}=value
    assert(Number.isFinite(raw))
    assert.equal(session(slot,x,{side:-side}).selected,false)
    assert.equal(session(slot,x,{side}).selected,Math.abs(raw)>=model.cut)
    strong+=Number(value.strong)
  }
  assert(strong>0 && strong<193)
})
