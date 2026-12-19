import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {lesson,verdict,answer,markets} from './guide-core.js'
import {study,examples} from './review-data.js'
import {rowReport,pairedPanel} from './paired-view.js'
for(const page of ['sim','main','report']){
  for(const s of Object.keys(markets)){
    const steps=lesson(page,s)
    assert.equal(steps.length,6)
    assert.ok(steps[3].quiz)
    assert.ok(steps.every(p=>p.title&&p.body))
    assert.doesNotMatch(JSON.stringify(steps),/undefined|NaN|Infinity|<script/)
    assert.match(answer('¿Cuánto acertó?',{symbol:s,control:{n:64,hits:30}}),/30 de 64/)
  }
}
for(const f of ['index','home','simulador']){
  const html=await readFile(new URL(f+'.html',import.meta.url),'utf8')
  assert.equal(html.split('id="easyLaunch"').length,2)
  assert.ok(html.includes('/mesa/guide.css')&&html.includes('/mesa/guide.js'))
}
const code=await readFile(new URL('guide.js',import.meta.url),'utf8')
assert.doesNotMatch(code,/\/mesa\/broker|\.value\s*\+\s*'\&'|postMessage|\btoken\b/)
assert.equal((code.match(/fetch\(/g)||[]).length,1)
assert.match(answer('¿Por qué bajó del 53%?'),/372 de 690/)
assert.match(answer('¿Me conviene comprar?'),/No envía órdenes/)
assert.match(answer('necesito el token'),/No escribas claves/)
assert.doesNotMatch(answer('<img src=x>'),/<img/)
assert.equal(verdict(null,0),null)
assert.equal(examples.length,690)
assert.equal(new Set(examples.map(r=>r[0])).size,690)
const {core:c,extension:o}=study
assert.equal(c.all.n,11320)
assert.equal(c.all.hybrid.hits,5802)
assert.equal(c.selected.hybrid.hits,372)
assert.deepEqual(c.selected.prior,c.selected.hybrid)
assert.equal(o.all.n,201)
assert.ok(o.first>c.last)
assert.ok(c.hybridLift[0]<0&&c.hybridLift[1]>0)
for(const [k,key] of ['prior','neural','adaptive'].entries()){
  assert.equal(examples.filter(row=>verdict(row,1).forecasts[k].hit).length,c.selected[key].hits)
}
for(const row of examples){
  assert.ok(row.slice(1,4).every(i=>i>0&&i<1e6))
  assert.notEqual(verdict(row,0).hit,verdict(row,1).hit)
  assert.doesNotMatch(rowReport(row),/undefined|NaN|Infinity/)
}
const html=pairedPanel()
assert.doesNotMatch(html,/undefined|NaN|Infinity/)
assert.match(html,/53,91/)
assert.match(html,/51,25/)
assert.match(html,/48,99/)
console.log('Guided steps, historical exercises, result attribution and paired forecasts verified')

assert.match(answer('¿Qué es el 51,25 %?'),/5.802 de 11.320/)
assert.match(answer('¿Estamos al 70 %?'),/No se ha demostrado/)

import {periodSummary} from './paired-view.js'
assert.match(answer('¿Datos nuevos?'),/42 de 81/)
assert.match(answer('¿Qué es el sesgo?'),/Sesgo y fiabilidad/)
assert.match(answer('¿Para qué sirven los especialistas?'),/24 cierres/)
assert.match(answer('¿Me conviene comprar en diciembre?'),/No envía órdenes/)
assert.match(answer('¿Qué hace el corregido?'),/adaptativo/)
for(const key of ['core','extension','forward']){
  const item=study[key]
  for(const where of ['all','selected']){
    const group=item[where]
    for(const kind of ['rotation','corrected']){
      const r=group[kind]
      assert.equal(r.n,group.n)
      assert.equal(r.hits,r.upHits+r.downHits)
      assert.equal(r.trades,group.n+group.flat)
      assert.equal(r.callsUp,r.upHits+r.n-r.up-r.downHits)
    }
  }
  assert.equal(item.cost.rotation.n,item.cost.hybrid.n)
  assert.ok(!item.passes)
  assert.doesNotMatch(periodSummary(key),/NaN|undefined|Infinity/)
}
assert.equal(study.archive.control.matched,6900)
assert.equal(study.forward.all.n,396)
assert.equal(study.forward.selected.n,81)
assert.equal(study.forward.selected.hybrid.hits,42)
assert.equal(study.forward.selected.hybrid.callsUp,81)
assert.equal(study.forward.byMonth.reduce((s,m)=>s+m.base.n,0),81)
assert.equal(study.forward.byMonth.reduce((s,m)=>s+m.base.hits,0),42)
assert.equal(periodSummary('__proto__'),periodSummary('core'))
assert.match(pairedPanel('forward'),/solo pronosticó subidas/)
console.log('Verified tick overlap, later periods, rolling screen and guide responses passed')
assert.equal(study.core.all.mixed.hits,5889)
assert.equal(study.core.all.corrected.hits,5884)
assert.equal(study.forward.all.mixed.hits,216)
assert.equal(study.forward.all.corrected.hits,207)
assert.equal(study.forward.selected.corrected.hits,33)
for(const item of [study.core,study.extension,study.forward]){
  const {all,selected}=item
  assert.equal(all.mixed.hits,all.corrected.hits-selected.corrected.hits+selected.hybrid.hits)
  assert.equal(selected.mixed.hits,selected.hybrid.hits)
  assert.equal(all.mixed.trades,all.n+all.flat)
}
assert.match(answer('¿Y el mixto?'),/216 de 396/)
