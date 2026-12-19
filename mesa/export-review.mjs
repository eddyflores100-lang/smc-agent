// node mesa/export-review.mjs output/paired.json
// Build a fixed snapshot of the verified study. No market credentials or raw quotes.
import assert from 'node:assert/strict'
import {readFile,writeFile} from 'node:fs/promises'
const data=JSON.parse(await readFile(process.argv[2],'utf8'))
const {run,commit,examples,archive,rotation,corrected}=data
assert.ok(Number.isSafeInteger(run)&&run>0&&/^[a-f0-9]{40}$/.test(commit))
assert.equal(data.mode,'simulation')
assert.ok(archive?.control?.matched>=.995*archive.control.checked&&archive.control.checked>=5500)
assert.equal(examples.length,690)
assert.equal(data.core.selected.hybrid.hits,372)
const rows=[['periodo','muestra','modelo','aciertos','horas_con_direccion','tasa_pct','predijo_alza','subidas_reales','aciertos_alza','aciertos_baja','operaciones_simuladas','positivas','media_pb','media_con_1pb_extra','semanas','ejecucion']]
const percent=x=>x.n?(100*x.hits/x.n).toFixed(4):''
// Exploratory only. All totals are additive because the original selection is a
// subset of the very same paired windows, including flat returns in net results.
function route(a,b,h){
  assert.equal(b.n,h.n)
  assert.equal(b.trades,h.trades)
  const r={n:a.n,trades:a.trades,up:a.up}
  for(const k of ['hits','callsUp','upHits','downHits','wins'])r[k]=a[k]-b[k]+h[k]
  r.meanBP=(a.meanBP*a.trades-b.meanBP*b.trades+h.meanBP*h.trades)/a.trades
  r.stressBP=r.meanBP-1
  return r
}
function summarize(period,original,key){
  const a=rotation[key], b=corrected[key]
  assert.ok(a&&b)
  const out={first:original.first,last:original.last}
  for(const scope of ['all','selected']){
    const group=original[scope]
    const baseline=a[scope].hybrid
    assert.equal(baseline.hits,group.hybrid.hits)
    assert.equal(group.n,baseline.n)
    assert.deepEqual(baseline,b[scope].hybrid)
    out[scope]={...group,rotation:a[scope].rotation,corrected:b[scope].rotation}
  }
  out.all.mixed=route(b.all.rotation,b.selected.rotation,b.selected.hybrid)
  out.selected.mixed=b.selected.hybrid
  out.allLift=b.all.lift
  for(const [name,group] of Object.entries({todas:a.all,original:a.selected,fijo:a.cost,movil:b.cost})){
    const common=name==='todas'?b.all:name==='original'?b.selected:name==='fijo'?b.fixedCost:null
    const methods={combinacion:group.hybrid,mayoria_previa:group.majority}
    if(common){
      methods.adaptativo=group.rotation
      methods.corregido=common.rotation
    }else methods.corregido=group.rotation
    if(name==='todas'||name==='original')methods.mixto_exploratorio=(name==='todas'?out.all:out.selected).mixed
    for(const [method,v] of Object.entries(methods)){
      assert.equal(v.n,group.hybrid.n)
      assert.equal(v.hits,v.upHits+v.downHits)
      assert.equal(v.callsUp,v.upHits+v.n-v.up-v.downHits)
      rows.push([period,name,method,v.hits,v.n,percent(v),v.callsUp,v.up,v.upHits,v.downHits,
        v.trades,v.wins,v.meanBP?.toFixed(5)??'',v.stressBP?.toFixed(5)??'',group.weeks,run])
    }
  }
  out.cost=b.cost
  out.lift=b.selected.lift
  out.weeks=b.selected.weeks
  out.coverage=b.coverage
  out.passes=b.passes
  return out
}
const study={run,commit,archive,core:summarize('2024-01-02_2026-09-30',data.core,'core'),
  extension:summarize('2026-10-01_2026-10-19',data.extension,'october'),
  forward:summarize('2026-11-02_2026-12-04',data.forward,'forward')}
assert.ok(study.core.last<study.extension.first&&study.extension.last<study.forward.first)
assert.ok(study.forward.last==='2026-12-04'&&study.forward.first==='2026-11-02')
study.core.hybridLift=data.core.hybridLift
study.forward.byMonth=Object.entries(corrected.months).map(([month,record])=>{
  const a=record.selected
  return {month,base:a.hybrid,corrected:a.rotation}
})
for(const [i,k] of ['prior','neural','adaptive'].entries()){
  assert.equal(examples.filter(r=>Number(r[i+1]>500000)===r[4]).length,study.core.selected[k].hits)
}
const js='// Forecast snapshots only. Times in UTC seconds, probabilities in millionths.\nexport const study='+
  JSON.stringify(study)+'\nexport const examples='+JSON.stringify(examples)+'\n'
await writeFile(new URL('./review-data.js',import.meta.url),js)
await writeFile(new URL('./comparacion-horaria.csv',import.meta.url),rows.map(r=>r.join(',')).join('\n')+'\n')
