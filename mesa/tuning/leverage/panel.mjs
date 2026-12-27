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
export function leveragePanel(report){
  return `<section id="apalancamiento"><h2>Boty V7 · Apalancamiento simulado</h2>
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
