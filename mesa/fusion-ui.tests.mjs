import assert from 'node:assert/strict'
import {scores,run} from './fusion-scores.js'
import {renderFusion} from './fusion-ui.js'
assert.ok(Number.isSafeInteger(run))
assert.equal(Object.keys(scores).length,8)
for (const [name,s] of Object.entries(scores)) {
  assert.equal(s.schema,1)
  assert.equal(name,s.name)
  assert.equal(s.all.n+s.flat,s.rows)
  assert.ok(s.first>='2024-01-01'&&s.last<='2026-09-30')
  assert.equal(Object.values(s.annual).reduce((n,v)=>n+v.all.hits,0),s.all.hits)
  assert.equal(Object.values(s.annual).reduce((n,v)=>n+v.all.n,0),s.all.n)
  assert.ok(s.selected.n<=s.all.n)
  assert.ok(s.selected.hits<=s.all.hits)
  assert.ok(s.over70.n<=s.all.n)
  assert.ok(s.all.brier>=0&&s.all.brier<=1)
  assert.ok(s.threshold>=.025)
  assert.ok(Math.abs(s.all.hits/s.all.n-s.all.rate)<1e-6)
  if(s.horizon!=='1h')assert.ok(Math.abs(Object.values(s.experts).reduce((a,x)=>a+(x.weight??0),0)-1)<.0001)
  if(s.horizon==='1h'){
    const years=Object.values(s.annual)
    assert.equal(years.reduce((a,y)=>a+y.count,0),s.rows)
    for(const k of ['mae','same'])assert.ok(Math.abs(s.price[k]-years.reduce((a,y)=>a+y.count*y.price[k],0)/s.rows)<1e-6)
  }
  assert.match(s.traceHash,/^[a-f0-9]{64}$/)
  if(s.horizon==='1d')assert.ok(Number.isInteger(s.all.oldPrice))
}
const pane={}
const btns=['SPOT','SPOT1H','SPOT4H','XAUUSD'].map(choice=>({dataset:{choice},setAttribute(k,v){this[k]=v},addEventListener(k,f){this[k]=f}}))
const node={hidden:true,querySelectorAll:()=>btns,querySelector:()=>pane}
globalThis.location={search:'?s=XAUUSD'}
renderFusion(node,'XAUUSD')
assert.equal(node.hidden,false)
for(const b of btns){
  b.click()
  assert.equal(b['aria-pressed'],'true')
  assert.equal(btns.filter(x=>x['aria-pressed']==='true').length,1)
  assert.ok(pane.innerHTML.includes('Brier'))
  assert.equal(pane.innerHTML.includes('diferencial'),b.dataset.choice.endsWith('H'))
  assert.doesNotMatch(pane.innerHTML,/undefined|NaN|Infinity/)
}
console.log('Frozen fusion reports, annual denominators and horizon switching verified')
