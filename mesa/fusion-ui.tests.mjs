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

import {spotStudy as a,spotReport,hourlyPanel} from './neural-view.js'
const prior=scores.SPOT1H
assert.equal(a.all.n,prior.all.n)
assert.equal(a.baseline.hits,prior.all.hits)
assert.equal(a.baseline.up,prior.all.up)
assert.equal(a.all.n+a.flat,a.rows)
assert.equal(a.newOnOld.n,prior.selected.n)
assert.equal(a.oldOnNew.n,a.selected.n)
assert.equal(Object.values(a.annual).reduce((s,x)=>s+x.all.hits,0),a.all.hits)
assert.ok(a.status==='shadow'&&!a.passes)
assert.ok(a.lift[0]<0&&a.lift[1]>0)
assert.doesNotMatch(spotReport(),/undefined|NaN|Infinity/)
assert.match(spotReport(),/Red temporal/)
const test=Object.fromEntries(['Dense','Conv','Session','Logit','Pool','Balanced','Blend'].map(k=>
  [k,{n:100,hits:54,up:46,upCalls:0,correctDown:54,correctUp:0,brier:.25,balanced:.5}]))
const page=hourlyPanel('XAUUSD',{test,first:1,last:2,created:3,live:{n:0,logged:0},fit:1500,calibration:300,flat:2,selected:0})
assert.match(page,/baja en todos los casos/)
assert.match(page,/GC=F/)
assert.match(page,/Aún no hay pronósticos/)
assert.doesNotMatch(page,/undefined|NaN|Infinity/)
assert.match(hourlyPanel('BTCUSD',{live:{logged:0}}),/pendiente de verificación/)
import {committeePanel} from './neural-view.js'
assert.equal(committeePanel({live:{}}),'')
const measure={rows:100,n:99,hits:52,up:50,upHit:25,downHit:27,tripleHits:36,upPred:50,
  signals:0,correct:0,positive:0,trades:0,meanBP:null}
const paper=committeePanel({committee:measure,live:{},fee:4})
assert.match(paper,/Tres escenarios/)
assert.match(paper,/próximo cierre válido/)
assert.doesNotMatch(paper,/NaN|Infinity|undefined/)
const settled=committeePanel({committee:{...measure,signals:10,correct:7,trades:11,positive:4,meanBP:-2.5},fee:4,
  live:{committee:{logged:2,closed:2,pending:0,last:{reason:'drift',recorded:3600},paired:{n:2,control:1,hits:2},
    tripleHits:1,trades:1,positive:0,meanBP:-6}}})
assert.match(settled,/70,00/)
assert.match(settled,/pausa por aumento de errores/)
assert.match(settled,/-2,50 pb/)
assert.doesNotMatch(settled,/NaN|Infinity|undefined/)
