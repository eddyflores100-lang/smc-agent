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
export function leveragePanel(report){
  const live=!report?'Seguimiento no disponible.':report.missing?
    'Faltan precios intermedios en '+report.missing+' compras. La comparación se suspendió para evitar saldos incompletos.':
    report.complete?list(report.scenarios):'Aún no hay compras cerradas en este registro.'
  return `<section id="apalancamiento"><h2>Simulador de apalancamiento · V6</h2>
    <p class="caption">Cada prueba empieza con US$ 1.000 virtuales. Las señales son de V5. El saldo cambia con cada operación.</p>
    <div class="study lv">
    ${choices('period',times,'Período histórico')}${choices('cost',labels,'Escenario')}
    <p>Abre una fila para ver el saldo, los costes y el margen. La caída se mide desde el máximo alcanzado, con precios de cada minuto.</p>
    ${['long','extension'].map((name,i)=>`<div class="lv-period lv-p${i}">${scenarios.map((k,j)=>`<div class="lv-scenario lv-c${j}">${list(historical[name][k])}</div>`).join('')}</div>`).join('')}
    <p class="note">Fijo V5 conserva US$ 1.000 por compra. Los múltiplos usan el saldo actual. Dinámico varía entre 0 y 3× según los cierres previos. Tope 2× ajusta el tamaño con la variación de hasta 12 resultados recientes.</p>
    <details><summary>Supuestos y límites de la simulación</summary>
      <p>Se usa el diferencial observado y se descuentan US$ 0,10 por cada US$ 1.000 operados más una financiación hipotética del 8 % anual prorrateada sobre la posición. Costes dobles eleva esas cifras a US$ 0,20 y 16 %. El salto adverso reduce un 0,5 % adicional la cotización del peor minuto relativo de la muestra.</p>
      <p>Se exige un margen del 5 % y se simula un cierre cuando el capital alcanza el 50 % del margen o menos. Pueden faltar movimientos entre observaciones. Las condiciones reales dependen del bróker. Los resultados históricos no predicen ganancias futuras.</p>
    </details>
    <p class="note"><strong>Swissquote · Últimos 120 días · Escenario base</strong></p>
    ${live}${report?`<p>Señales pendientes ${report.pending}. Precios cada cinco minutos. El saldo se reconstruye desde el inicio de la ventana con las decisiones registradas.</p>`:''}
    <a href="https://github.com/eddyflores100-lang/smc-agent/tree/main/mesa/tuning/leverage">Método y pruebas de V6</a></div></section>`
}
