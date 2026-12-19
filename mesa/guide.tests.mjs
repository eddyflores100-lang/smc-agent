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
