import {benchmarks,timing} from './feedback-evidence.mjs'
import {monthly} from './month-evidence.mjs'
import {experiments} from './native-evidence.mjs'
import {defaults} from './native.mjs'
import {terms} from './engine.mjs'
import {historical} from './evidence.mjs'
const nf=new Intl.NumberFormat('es-EC',{minimumFractionDigits:2,maximumFractionDigits:2})
const usd=v=>v==null?'—':(v<0?'−':'')+'$'+nf.format(Math.abs(v))
const title=k=>({fixed:'Fijo V5',adaptive:'Dinámico',capped:'Tope 2×'})[k]??k+'×'
const tag=(v,label)=>`<span><small>${label}</small>${v}</span>`
function entry(r){
  return `<details class="lv-item"><summary><strong>${title(r.policy)}</strong>
    <span class="${r.profit<0?'neg':'pos'}">${r.profit>0?'+':''}${usd(r.profit)}</span>
    <span class="lv-risk">${nf.format(r.ddPct)} %<i style="width:${Math.min(100,r.ddPct)}%"></i></span>
    <span>${r.trades}</span></summary>
    <div class="lv-facts">
      ${tag(usd(r.balance),'Saldo final')}${tag(usd(r.dd),'Caída máxima')}${tag(usd(r.worst),'Peor compra')}
      ${tag(usd(r.maxMargin),'Margen máximo')}${tag(usd(r.minFree),'Margen libre mínimo')}${tag(r.forced,'Cierres forzosos')}
      ${tag(usd(r.fees),'Coste adicional')}${tag(usd(r.finance),'Financiación')}${tag(r.wins,'Con ganancia')}
      ${tag(r.denied,'Sin margen')}${tag(r.paused,'En pausa')}${tag(usd(r.trades?r.profit/r.trades:null),'Media por compra')}
    </div></details>`
}
function list(rows){
  return `<div class="lv-head"><span>Plan</span><span>Resultado</span><span>Caída máx.</span><span>Compras</span></div>${rows.map(entry).join('')}`
}
const labels=['Base','Costes dobles','Salto adverso']
const scenarios=['standard','expensive','gap']
const times=['2025 al 19 oct. 2026','1 nov. al 18 dic. 2026']
function choices(id,opts,legend){
  return `<fieldset><legend>${legend}</legend>${opts.map((x,i)=>`<label><input type="radio" name="${id}" value="${i}" ${i===0?'checked':''}><span>${x}</span></label>`).join('')}</fieldset>`
}
export const leverageCSS=`
#v8{margin-bottom:16px}
.v8-call{background:#0b191c;border-left:3px solid #eec97e;padding:12px 14px;margin:14px 0;border-radius:6px}
.v8-call strong{color:#f5cd7a;font-size:19px}
.v8-grid{display:grid;grid-template-columns:1.4fr .9fr 1fr 1fr;align-items:center;gap:5px;text-align:right;font-variant-numeric:tabular-nums;font-size:15px}
.v8-grid>:first-child{text-align:left;overflow-wrap:anywhere}.v8-label{font-size:13px;color:#b1c3c3}
.v8-rule{border-top:1px solid #294045}.v8-rule summary{padding:12px 0;list-style:none}
.v8-rule summary::-webkit-details-marker{display:none}.v8-rule strong:before{content:'+ ';color:#f5cd7a}.v8-rule[open] strong:before{content:'− '}
.v8-info summary{color:#f5cd7a;font-size:14px}
@media(max-width:480px){.v8-grid{font-size:12px;grid-template-columns:1.6fr .85fr 1fr 1fr;gap:3px}.v8-label{font-size:11px}}

.mo{margin:12px 0 18px}.mo-line,.mo-rule{display:grid;gap:5px;grid-template-columns:1.15fr .9fr 1.15fr 1fr;font-size:14px;align-items:center;text-align:right;border-bottom:1px solid #294045;padding:7px 0;font-variant-numeric:tabular-nums}
.mo-rule{grid-template-columns:1.65fr .85fr 1fr 1fr}
.mo-head{font-size:12px;color:#b1c3c3}.mo-line span:first-child,.mo-rule span:first-child{text-align:left}
.mo summary{color:#f5cd7a;padding:11px 0;font-size:14px}
.mo-high,.mo:has([name=monthlyCost][value="1"]:checked) .mo-normal{display:none}
.mo:has([name=monthlyCost][value="1"]:checked) .mo-high{display:block}
@media(max-width:480px){.mo-line,.mo-rule{font-size:12px;gap:3px}.mo-head{font-size:11px}}

#v7{padding-bottom:16px;border-bottom:1px solid #355056;margin-bottom:18px}
.lv h3{margin-bottom:10px}.lv-default{border-left:3px solid #f5cd7a;font-weight:650}
.lv-default small{font-weight:400}.lv summary{cursor:pointer}.lv-experiment{margin:12px 0;font-size:14px}.lv-experiment summary{color:#f5cd7a}
.lv fieldset{display:flex;flex-wrap:wrap;gap:6px;border:none;padding:0;margin:12px 0;min-width:0}
.lv legend,.lv-head{color:#b1c3c3;font-size:13px;margin-bottom:6px}
.lv label{cursor:pointer;position:relative}.lv input{position:absolute;opacity:0;width:1px}
.lv label span{display:block;padding:8px 11px;font-size:14px;background:#20373a;color:#d7e9e3;border-radius:8px}
.lv input:checked+span{background:#f5cd7a;color:#132125;font-weight:650}
.lv input:focus-visible+span,.lv summary:focus-visible{outline:2px solid #67dfb5;outline-offset:2px}
.lv .lv-period,.lv .lv-scenario{display:none}
.lv:has([name=period][value="0"]:checked) .lv-p0,.lv:has([name=period][value="1"]:checked) .lv-p1,
.lv:has([name=cost][value="0"]:checked) .lv-c0,.lv:has([name=cost][value="1"]:checked) .lv-c1,.lv:has([name=cost][value="2"]:checked) .lv-c2{display:block}
.lv-head,.lv-item summary{display:grid;grid-template-columns:1.1fr 1.25fr 1.2fr 1fr;gap:8px;align-items:center;text-align:right}
.lv-item summary{font-size:15px;cursor:pointer;padding:11px 0;border-top:1px solid #294045;list-style:none}
.lv-item summary::-webkit-details-marker{display:none}
.lv-item strong,.lv-head span:first-child{text-align:left}
.lv-item strong:before{content:'+';color:#b1c3c3;margin-right:6px}.lv-item[open] strong:before{content:'−'}
.lv .pos{color:#79e7bb}.lv .neg{color:#ffa498}
.lv-risk{position:relative}.lv-risk i{background:#edab72;position:absolute;bottom:-3px;right:0;height:2px}
.lv-facts{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;background:#0c191c;padding:14px;border-radius:8px;margin-bottom:9px}
.lv-facts small{display:block;line-height:1.25}.lv-facts span{overflow-wrap:anywhere}
@media(max-width:600px){.lv-head,.lv-item summary{gap:3px;font-size:12px;grid-template-columns:1.23fr 1.27fr 1.09fr .95fr}
.lv-head{font-size:11px}.lv-item strong:before{margin-right:2px}.lv-facts{grid-template-columns:1fr 1fr;font-size:14px}
.lv label span{font-size:13px;padding:8px}.lv.study{padding:12px}}
`
const cashKeys=['balance','dd','profit','worst','maxMargin','minFree','fees','finance','turnover']
function scale(r){
  const row={...r}
  for(const k of cashKeys)if(row[k]!=null)row[k]*=defaults.initial/terms.initial
  return row
}
function summary(r){
  return `<div class="lv-facts lv-default">
    ${tag(usd(r.balance),'Saldo a 2×')}${tag(usd(r.profit),'Resultado neto')}
    ${tag(nf.format(r.ddPct)+' %','Caída máxima')}${tag(r.wins+' / '+r.trades,'Con ganancia')}
  </div>`
}
function scenario(name,k){
  const all=historical[name][k].map(scale),base=all.find(r=>r.policy===String(defaults.defaultX))
  const [trial,unit]=experiments[name][k]
  return `${summary(base)}${list(all)}
    <details class="lv-experiment"><summary>Prueba con salidas anticipadas · ${usd(trial.profit)}</summary>
      <p>Se probaron tamaños de 1× a 5× según los cierres anteriores. Con las mismas salidas y 1×, el resultado fue ${usd(unit.profit)}. La variante de tamaño variable registró una caída máxima de ${nf.format(trial.ddPct)} %.</p>
      <p>Salidas por pérdida ${trial.exits.stop}, por objetivo ${trial.exits.target} y por tiempo ${trial.exits.time}. Esta variante sigue en evaluación.</p>
    </details>`
}
function tracking(report){
  const p=report?.paper
  if(!p)return 'Seguimiento no disponible.'
  if(p.status==='missing')return 'Faltan precios en '+report.missing+' compras. Cálculo suspendido.'
  return `${summary(p.account)}
    <p>${p.account.trades?'El saldo incluye solo compras cerradas.':'Aún no hay compras cerradas.'} Pendientes de liquidar ${report.pending}.</p>
    ${p.status==='halted'?'<p>Simulación detenida por saldo insuficiente.</p>':''}
    ${p.plans.map(q=>`<p>Señal pendiente · ${q.x}× · Entrada prevista ${new Date(q.entry*1000).toISOString().slice(0,16).replace('T',' ')} UTC</p>`).join('')}
    ${report.complete?`<details><summary>Comparar el seguimiento con otros tamaños</summary>${list(report.scenarios.map(scale))}<p>Variante experimental con salidas anticipadas · ${usd(p.candidate.profit)}</p></details>`:''}`
}
const compact=n=>(n>0?'+':'')+nf.format(n)+' %'
const names=['Ene','Feb','Mar','Abr','May','Jun','Jul','Ago','Sep','Oct','Nov','Dic']
const label=m=>names[Number(m.slice(-2))-1]+' '+m.slice(0,4)
const partial=m=>['2026-10','2026-12'].includes(m)
const titleRule={base:'Boty 2×',lock:'Pausa al ganar 1 %',brake:'Pausa al perder 1 %',short:'Salir a 15 minutos',tight:'Diferencial ≤ 1 pb',daily:'Una al día',cool:'Pausa diaria tras perder',trail:'Proteger la mitad',relative:'Diferencial relativo'}
function monthLine(r,historical=false){
  const flag=historical&&partial(r.month)
  return `<div class="mo-line"><span>${label(r.month)}${flag?' *':''}</span><span>${r.trades}</span><span class="${r.pct<0?'neg':'pos'}">${compact(r.pct)}</span><span>${usd(r.net)}</span></div>`
}
const monthHead='<div class="mo-line mo-head"><span>Mes UTC</span><span>Compras</span><span>Retorno</span><span>Neto</span></div>'
function monthSheet(group){
  const rows=group.rows,full=rows.filter(r=>!partial(r.month)),sorted=full.map(r=>r.pct).sort((a,b)=>a-b)
  const median=(sorted[10]+sorted[11])/2
  return `<div class="lv-facts">
    ${tag(sorted.filter(v=>v>0).length+' / 22','Meses positivos')}${tag(compact(median),'Mediana mensual')}
    ${tag(compact(sorted.at(-1)),'Mejor mes')}${tag(compact(sorted[0]),'Peor mes')}
    </div>
    ${monthHead}${rows.slice(-6).reverse().map(r=>monthLine(r,true)).join('')}
    <details class="mo-old"><summary>Ver los 18 meses anteriores</summary>
    ${monthHead}${rows.slice(0,-6).reverse().map(r=>monthLine(r,true)).join('')}</details>
    <p>* Octubre llega hasta el día 19 y diciembre hasta el 18. Ambos se excluyen del resumen de meses completos. Noviembre inicia una segunda prueba con US$ 100.</p>
    <details class="mo-daily"><summary>Primera compra del día · Ver mes a mes</summary>
    <p>Segunda cuenta simulada. Solo acepta la primera señal apta de cada día UTC. Mejoró el saldo en la primera prueba y perdió más en la segunda. Se mantiene en paralelo.</p>
    ${monthHead}${group.daily.slice().reverse().map(r=>monthLine(r,true)).join('')}</details>
    <details class="mo-rules"><summary>Comparar ocho reglas con Boty</summary>
    <p>Los meses positivos se cuentan sobre 22 completos. El neto de cada prueba incluye también su mes parcial. Cada regla se probó por separado.</p>
    <div class="mo-rule mo-head"><span>Regla</span><span>Meses +</span><span>Prueba 1</span><span>Prueba 2</span></div>
    ${group.rules.map(([rule,count,one,two])=>`<div class="mo-rule"><span>${titleRule[rule]}</span><span>${count}</span><span>${usd(one)}</span><span>${usd(two)}</span></div>`).join('')}
    <p>La primera prueba abarca enero de 2025 a octubre de 2026. La segunda incluye noviembre y parte de diciembre de 2026. Son ensayos históricos exploratorios.</p></details>`
}
function monthlyPanel(p){
  return `<section class="study lv mo" id="mensual"><h3>Rentabilidad mensual · 2×</h3>
    <p>Simulación de compras de oro con US$ 100. Cada porcentaje usa el saldo al inicio del mes y descuenta costes estimados.</p>
    ${choices('monthlyCost',['Base','Costes dobles'],'Historial de Dukascopy')}
    <div class="mo-normal">${monthSheet(monthly.standard)}</div><div class="mo-high">${monthSheet(monthly.expensive)}</div>
    <p class="note"><strong>Seguimiento de Swissquote · 120 días</strong></p>
    ${!p||p.status==='missing'||p.account?.forced?'<p>Desglose mensual no disponible.</p>':p.monthly?.length?monthHead+p.monthly.slice().reverse().map(r=>monthLine(r)).join('')+'<p>Solo meses con cierres observados. La ventana puede incluir meses parciales.</p>':'<p>Aún no hay cierres para calcular el rendimiento mensual.</p>'}
    ${p?.daily?`<p>Prueba de una compra al día · ${p.daily.account.trades} cierres · ${p.daily.account.trades?usd(p.daily.account.profit):'sin resultado aún'} · ${p.daily.plans.length} pendientes</p>`:''}
    </section>` 
}
const names8={base:'Boty V7',loss:'Tras pérdida',learn:'Aprendizaje',daily:'Una al día',win:'Tras ganancia'}
function row8(k){
  const a=benchmarks.long[k],b=benchmarks.extension[k]
  const money=x=>(x>0?'+':'')+usd(x)
  const facts=r=>`<div class="lv-facts">
    ${tag(r.wins+' / '+r.n,'Compras con ganancia')}${tag(usd(r.net/r.n),'Media por compra')}
    ${tag(nf.format(r.dd)+' %','Caída máxima')}${tag(usd(r.stress),'Costes dobles')}
    ${tag(usd(r.withoutBest),'Sin la mejor compra')}${tag(compact(r.worst),'Peor mes completo')}
    </div>`
  return `<details class="v8-rule"><summary class="v8-grid"><strong>${names8[k]}</strong>
    <span>${a.positive+b.positive}/22</span><span class="${a.net>0?'pos':'neg'}">${money(a.net)}</span>
    <span class="${b.net>0?'pos':'neg'}">${money(b.net)}</span></summary>
    <p>Primera prueba · Enero de 2025 al 19 de octubre de 2026</p>${facts(a)}
    <p>Segunda prueba · 1 de noviembre al 18 de diciembre de 2026</p>${facts(b)}</details>`
}
function panel8(f){
  const status={scheduled:'El seguimiento comienza el 28 de diciembre de 2026 a las 00:00 UTC.',missing:'Faltan precios. Comparación suspendida.',halted:'Se suspendió la comparación por margen.',waiting:'Sin compras cerradas desde el inicio de la prueba.',tracking:'Cierres observados en la ventana de seguimiento.'}
  return `<section id="v8" class="study lv">
    <h3>Boty V8 · Compras repetidas</h3>
    <p>US$ 100 virtuales por prueba · 2× · Oro frente al dólar</p>
    <div class="v8-call"><strong>12 de 22 meses positivos</strong>
    <p>La regla tras pérdida sumó dos meses positivos más que V7. En la prueba reciente perdió más. V7 sigue como referencia.</p></div>
    <div class="v8-grid v8-label"><span>Regla</span><span>Meses +</span><span>Prueba 1</span><span>Prueba 2</span></div>
    ${Object.keys(names8).map(row8).join('')}
    <p>Abre cada fila para ver el riesgo y los costes. Los importes son resultados acumulados en dos pruebas independientes. La primera cubre 2025 hasta el 19 de octubre de 2026. La segunda va del 1 de noviembre al 18 de diciembre de 2026. Se excluyen los meses parciales del recuento.</p>
    <details class="v8-info"><summary>Cómo se evalúan las señales</summary>
    <p>Se conserva la primera señal del día UTC. Tras pérdida y Tras ganancia evalúan el último resultado disponible de V7 ese día, incluso si la variante descartó la compra. Se mantiene 2× sobre el saldo actualizado.</p>
    <p>Aprendizaje exige al menos cinco señales adicionales resueltas en 90 días y un promedio neto positivo, limitando cada observación a ±20 puntos básicos para calcularlo. Las compras omitidas enseñan al filtro sin sumar al saldo.</p>
    <p>También se entrenó un modelo de horarios con los tres años anteriores a cada evaluación. Comprar a la hora elegida habría perdido ${usd(Math.abs(timing.early.clock.profit))} en 2023 y 2024. Se descartó.</p>
    </details>
    <div class="note"><strong>Validación con nuevas señales · Swissquote</strong>
      <p>${status[f?.state]??'Seguimiento no disponible.'}</p>
      ${f?.accounts?Object.entries(f.accounts).map(([k,a])=>`<p>${names8[k]} · ${a.trades} cierres · ${a.trades?usd(a.profit):'sin resultado'} · ${a.plans.filter(p=>p.take).length} pendientes${a.test?' · '+({collecting:'recopilando datos',hold:'en observación',review:'revisar resultados'})[a.test]:''}</p>`).join(''):''}
      <p>La revisión requiere tres meses completos con actividad, 30 cierres por cuenta y cinco decisiones distintas. Se compara el neto, los meses positivos, la caída y el resultado con costes dobles. Sin cambios automáticos de estrategia ni órdenes reales.</p>
    </div></section>`
}
export function leveragePanel(report){
  return `<section id="apalancamiento"><h2>Simulación de oro · US$ 100</h2>
    ${panel8(report?.feedback)}
    ${monthlyPanel(report?.paper)}
    <div class="study lv">
    <div id="v7"><h3>US$ 100 virtuales · 2× por defecto</h3>
    <p>Boty simula cada compra de V5 con el doble del saldo disponible. Empieza con una posición de US$ 200 y recalcula el tamaño después de cada cierre. El apalancamiento amplifica también las pérdidas.</p>
    <p class="note"><strong>Seguimiento de Swissquote · Últimos 120 días</strong></p>
    ${tracking(report)}
    <p>Se reconstruye la cuenta con precios cada cinco minutos. No se envían órdenes.</p></div>
    <h3>Historial de Dukascopy</h3>
    <p>Las dos muestras comienzan por separado con US$ 100. El resultado incluye costes estimados. La caída se mide desde el máximo anterior con precios de cada minuto.</p>
    ${choices('period',times,'Período histórico')}${choices('cost',labels,'Escenario')}
    ${['long','extension'].map((name,i)=>`<div class="lv-period lv-p${i}">${scenarios.map((k,j)=>`<div class="lv-scenario lv-c${j}">${scenario(name,k)}</div>`).join('')}</div>`).join('')}
    <p class="note">Abre una fila para ver los costes y el margen. Fijo V5 mantiene US$ 100 por compra. Los múltiplos usan el saldo actual. Dinámico varía entre 0 y 3× según los cierres previos. Tope 2× ajusta el tamaño con hasta 12 resultados recientes.</p>
    <details><summary>Supuestos y límites de la simulación</summary>
      <p>Se usa el diferencial observado y se descuentan US$ 0,10 por cada US$ 1.000 operados más una financiación hipotética del 8 % anual prorrateada sobre la posición. Costes dobles eleva esas cifras a US$ 0,20 y 16 %. El salto adverso reduce un 0,5 % adicional la cotización del peor minuto relativo de la muestra.</p>
      <p>Se exige un margen del 5 % y se simula un cierre cuando el capital alcanza el 50 % del margen o menos. Pueden faltar movimientos entre observaciones. Las condiciones reales dependen del bróker. Los resultados históricos no predicen ganancias futuras.</p>
    </details>
    <a href="https://github.com/eddyflores100-lang/smc-agent/tree/main/mesa/tuning/leverage">Método y resultados de Boty</a></div></section>`
}
