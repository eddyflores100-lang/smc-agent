import {selection} from './selection.mjs'
import {research as e} from './evidence.mjs'
const count=n=>n.toLocaleString('es-EC')
const num=(v,d=2)=>v==null?'—':v.toFixed(d).replace('.',',').replace('-','−')
const pct=v=>v==null?'—':num(100*v)+' %'
const money=(v,d=2)=>v==null?'—':(v<0?'−':v>0?'+':'')+'$'+num(Math.abs(v),d)
const accuracy=s=>s.n?pct(s.hits/s.n):'—'
const clock=new Intl.DateTimeFormat('es-EC',{timeZone:'America/Guayaquil',month:'short',day:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'})
const when=t=>clock.format(t*1000)
const cell=(title,value,note='')=>`<div class="ten-box"><small>${title}</small><strong>${value}</strong><small>${note}</small></div>`
const line=(a,b,c,d)=>`<div class="ten-line"><span>${a}</span><span>${b}</span><span>${c}</span><span>${d}</span></div>`
const title=(...row)=>'<div class="ten-head">'+line(...row)+'</div>'
const rules={v9:'V9 · referencia',probability:'Beneficio neto',committee:'Votación',mix:'Pesos variables',direction:'Dirección',friction:'Coste relativo',trend:'Tendencia',special:'Solo señales V9'}
const families={rsi:'RSI 6 y 14',macd:'MACD',bands:'Bollinger',kaufman:'Kaufman y ajuste',risk:'Riesgo y saltos',spread:'Diferencial',serial:'Dependencia temporal'}
export const css10=`
#v10{margin:24px 0 18px;overflow-wrap:anywhere}#v10 h2{margin:0;font-size:22px}
#v10 h3{font-size:17px;margin:14px 0 6px}#v10 summary{font-size:15px;font-weight:600;color:#f5cd7a;padding:13px 0;cursor:pointer}
#v10 summary:focus-visible{outline:2px solid #67dfb5;outline-offset:2px}
#v10 details{border-top:1px solid #355056}#v10 details:last-child{margin-bottom:-10px}
#v10 .ten-cards{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin:14px 0}
#v10 .ten-box{background:#0b181c;border:1px solid #284147;padding:13px;border-radius:12px}
#v10 small{display:block;line-height:1.4}#v10 .ten-box strong{display:block;font-size:24px;line-height:1.35;margin:5px 0}
#v10 .ten-line{display:grid;grid-template-columns:1.45fr 1fr 1fr 1fr;gap:8px;font-size:14px;align-items:center;text-align:right;border-top:1px solid #294045;padding:8px 0}
#v10 .ten-line span:first-child{text-align:left}#v10 .ten-head .ten-line{font-size:13px;color:#b1c3c3;border:0}
#v10 .ten-info{font-size:14px;padding:12px 14px;border-left:3px solid #67dfb5;background:#162e31;border-radius:0 8px 8px 0;margin:14px 0}
#v10 .ten-info p{margin:5px 0 0}#v10 .ten-info strong{color:#b8efdc}#v10 .ten-up{color:#86ecc8}#v10 .ten-down{color:#ffb6a7}
#v10 .ten-bar{height:4px;background:#375256;margin:10px 0 0;border-radius:6px;overflow:hidden}#v10 .ten-bar div{height:4px;background:#67dfb5}
@media(max-width:640px){#v10 .ten-cards{grid-template-columns:1fr;gap:6px}#v10 .ten-box{padding:10px 11px;display:grid;grid-template-columns:1fr auto;align-items:center;column-gap:6px}
#v10 .ten-box strong{font-size:19px;grid-area:1/2/3/3}#v10 .ten-box small{font-size:12px}
#v10 .ten-line,#v10 .ten-head .ten-line{font-size:12px;gap:4px;grid-template-columns:1.22fr 1fr 1fr 1fr}
#v10 .ten-line span:not(:first-child){overflow-wrap:normal}#v10 .ten-info{padding:10px}}
@media(max-width:374px){#v10 .ten-line,#v10 .ten-head .ten-line{font-size:11px;gap:3px}}
`
function snapshot(r){
  if(!r)return '<div class="ten-info">Registro de V10 temporalmente no disponible. Las cifras históricas siguen separadas.</div>'
  const s=r.live,f=s.forecast
  const stamp=s.last?'Último precio del '+when(s.last)+' · Quito.':'Sin precios recientes.'
  let result
  if(!s.current){
    const state=!s.points?'Sin precio reciente':s.points<49?'Reuniendo historial':s.latest&&!s.valid?'Última revisión sin señal':'En espera de la siguiente evaluación'
    result=`<strong>${state} · ${s.points} / 49</strong><p>${stamp} Se requieren 49 cotizaciones válidas consecutivas de cinco minutos. Se evalúa cada media hora de mercado abierto.</p>
    <div class="ten-bar" aria-hidden="true"><div style="width:${100*s.points/49}%"></div></div>`
  }else{
    const signal=s.v9?('V9 simula una compra. El filtro neto la '+(f.netFilter?'acepta.':'descarta.')+' La votación la '+(f.committee?'acepta.':'descarta.')):'V9 no seleccionó esta ventana para compra.'
    result=`<strong>Pronóstico del ${when(s.latest)} · Quito</strong>
      <p>Subida del precio medio <strong>${pct(f.up)}</strong> · Beneficio neto de compra <strong>${pct(f.win)}</strong></p>
      <p>Variante del 55 % · ${f.select55===null?'Se abstiene por baja confianza.':f.select55?'Estima una subida.':'Estima un precio igual o menor.'}</p>
      <p>${signal} Entrada virtual a los 5 minutos y salida a los 35. ${stamp}</p>`
  }
  return `<div class="ten-info">${result}</div>
    <p>Últimos 30 días · ${r.closed} evaluaciones cerradas · ${r.pending} pendientes · ${r.gap} sin señal válida · ${r.missing} sin cierre verificable.</p>`
}
function stream(r){
  if(!r)return ''
  const q=r.live.forecast
  const summary=Object.entries({basic:'Modelo básico',fixed:'Combinación fija',online:'Corrección local',mix:'Pesos variables'}).map(([id,name])=>
    line(name,accuracy(r.scores.up[id]),num(r.scores.up[id].brier,5),num(r.scores.win[id].brier,5))).join('')
  const p=r.purchases
  const cash=p.accounts?title('Regla','Ganadas','Neto','Por compra')+Object.entries(rules).map(([k,label])=>{
    const s=p.accounts[k]
    return line(label,s.wins+' / '+s.trades,money(s.profit),money(s.mean,3))
  }).join(''):p.missing||p.halted?'<p>Comparación suspendida por datos incompletos o falta de margen.</p>':'<p>Todavía no hay compras de V9 cerradas en paralelo con V10.</p>'
  return `<details><summary>Seguimiento desde la activación</summary>
    <p>Cada media hora se guarda la estimación original, incluso si Boty no compra. Las columnas de error usan la puntuación de Brier. Un valor más bajo es mejor. El guion indica que falta evidencia.</p>
    ${title('30 días','Acierto dirección','Error dirección','Error neto')}${summary}
    ${q?`<p>Última lectura del ${when(r.live.latest)} · Quito. RSI 14 de ${num(q.indicators.rsi14,1)}, eficiencia de ${pct(q.indicators.efficiency)} y diferencial de ${num(q.indicators.spreadBP)} puntos básicos.</p>
      <p>${q.n} resultados conocidos de hasta 360. La corrección local empieza con 30. Pesos para dirección en orden básico, fijo y corregido · ${q.mix.up.weights.map(pct).join(' / ')}.</p>`:''}
    <p>Comparación con PAXG activa en ${r.paired.up.cross.n} casos · acierto sin PAXG ${accuracy(r.paired.up.online)} y con PAXG ${accuracy(r.paired.up.cross)}.</p>
    <h3>Compras en paralelo · 120 días</h3>
    <p>US$ 100 virtuales y 2× por variante · ${p.closed} cerradas · ${p.pending} pendientes · ${p.missing} incompletas.</p>${cash}
  </details>`
}
function calendar(k){return [...e.long_months[k].slice(0,21),e.recent_months[k][0]]}
const green=k=>calendar(k).filter(x=>x>0).length
const tint=x=>'<span class="'+(x<0?'ten-down':'ten-up')+'">'+num(x)+' %</span>'
function months(){
  const values=Object.fromEntries(['v9','probability','committee'].map(k=>[k,calendar(k)]))
  const months=['Ene','Feb','Mar','Abr','May','Jun','Jul','Ago','Sep','Oct','Nov','Dic']
  return `<details><summary>Rentabilidad de los 22 meses completos</summary>
    <p>Se compara cada mes por separado en UTC. Se omiten octubre y diciembre de 2026 porque las muestras terminan antes del fin de mes.</p>
    ${title('Mes','V9','Filtro neto','Votación')}
    ${values.v9.map((v,i)=>{
      const m=i===21?22:i
      return line(months[m%12]+' '+(m<12?2025:2026),tint(v),tint(values.probability[i]),tint(values.committee[i]))
    }).join('')}
    ${line('Positivos',green('v9')+' / 22',green('probability')+' / 22',green('committee')+' / 22')}
    <p>Las cifras se redondean al final. El apalancamiento amplifica también las pérdidas.</p>
  </details>`
}
function selectionPanel(r){
  const rows=list=>list.map(v=>line(pct(v.cut),v.n?v.hits+' / '+v.n:'—',accuracy(v),pct(v.coverage))).join('')
  return `<details><summary>Aciertos cuando Boty se abstiene</summary>
    <p>Se exige una probabilidad mínima a la dirección elegida, sea subida o precio igual o inferior. Al 55 %, por ejemplo, se omiten probabilidades de subida entre el 45 % y el 55 %. La cobertura indica qué fracción de las ventanas recibe pronóstico.</p>
    <h3>Periodo largo · ${count(selection.long[0].n)} ventanas</h3>
    ${title('Umbral','Aciertos','Tasa','Cobertura')}${rows(selection.long)}
    <h3>Tramo reciente · ${count(selection.recent[0].n)} ventanas</h3>
    ${title('Umbral','Aciertos','Tasa','Cobertura')}${rows(selection.recent)}
    <p>Al exigir el 55 % en el periodo largo, Boty acertó 275 de 487 frente a 273 del modelo básico en esas mismas ventanas. En la prueba separada de Swissquote, ese umbral dejó fuera los 137 casos. Un grupo pequeño puede exagerar la precisión. Estos umbrales se evalúan por separado y no autorizan compras.</p>
    ${r?.closed?`<h3>Desde la activación · últimos 30 días</h3>${title('Umbral','Aciertos','Tasa','Cobertura')}${rows(r.confidence)}`:''}
  </details>`
}
function comparison(){
  return `<details><summary>US$ 100 a 2× · comparar las ocho reglas</summary>
    <p>Simulaciones independientes. El periodo largo va de enero de 2025 al 19 de octubre de 2026. El tramo reciente va del 1 de noviembre al 18 de diciembre de 2026. Cada uno inicia con US$ 100.</p>
    ${title('Regla','Aciertos largos','Neto largo','Neto reciente')}
    ${Object.entries(rules).map(([k,name])=>{
      const v=e.long_trades[k],r=e.recent_trades[k]
      return line(name,v.wins+' / '+v.n,money(v.profit),money(r.profit))
    }).join('')}
    <h3>Riesgo en el periodo largo</h3>
    ${title('Regla','Por compra','Caída máx.','Costes ×2')}
    ${Object.entries(rules).map(([k,name])=>{
      const v=e.long_trades[k]
      return line(name,money(v.profit/v.n,3),num(v.dd)+' %',money(v.stress))
    }).join('')}
    <p>Se compra al precio vendedor y se sale al comprador. Se añaden un punto básico de coste y financiación anual supuesta del 8 %. La prueba de estrés duplica ambos cargos adicionales. El diferencial observado se mantiene.</p>
    <p>El filtro neto descarta el cuartil inferior según el umbral de 2024. La votación exige tres de cuatro criterios favorables entre dirección, beneficio, coste relativo y tendencia. Son pruebas exploratorias sobre periodos ya analizados.</p>
  </details>`
}
function indicators(){
  const group=(k,label)=>`<h3>${label}</h3>${title('Familia','Largo','Reciente','Mejora')}
    ${Object.entries({reduced:'Referencia',...families}).map(([id,name])=>{
      const a=e[k][id],b=e[k].reduced
      return line(name,num(a.long,6),num(a.recent,6),id==='reduced'?'—':(Number(a.long<b.long)+Number(a.recent<b.recent))+' / 2')
    }).join('')}`
  const q=e.swiss.cross.up
  return `<details><summary>Qué aportó cada familia de indicadores</summary>
    <p>Se añade una familia a la vez al mismo modelo básico. Menor error de Brier es mejor. La última columna cuenta en cuántos periodos se redujo el error.</p>
    ${group('groups_up','Subida del precio medio')}${group('groups_win','Compra con beneficio después de costes')}
    <p>Prueba separada con Swissquote y Kraken · En ${q.online.n} observaciones con datos suficientes hubo ${q.online.hits} aciertos de dirección sin PAXG y ${q.cross.hits} con PAXG. Esta comparación no interviene en las compras.</p>
    <h3>Cómo aprende V10</h3>
    <p>Dos regresiones y 40 árboles por objetivo. Se entrenaron con 42.773 ventanas de 2020 a 2023 y se calibraron con 11.188 de 2024. La corrección usa errores recientes de contextos similares. Otra variante cambia el peso de cada modelo según sus errores, por separado para cada objetivo.</p>
    <p>En el periodo largo, el error de beneficio neto pasó de ${num(e.long_win.basic.brier,6)} a ${num(e.long_win.online.brier,6)}. El margen de incertidumbre de la mejora direccional incluye cero en ambos periodos.</p>
    <p><a href="https://github.com/eddyflores100-lang/smc-agent/tree/main/mesa/tuning/learn10">Método y límites</a> · <a href="https://github.com/eddyflores100-lang/smc-agent/actions/runs/${e.run}">Prueba reproducible</a></p>
  </details>`
}
export function panel10(r){
  const s=e.long_up.online,a=e.long_trades.probability,b=e.long_trades.v9
  return `<section id="v10" class="study" aria-labelledby="ten-title">
    <div class="split"><h2 id="ten-title">V10 · Predicción a 30 minutos</h2><span class="pill">En simulación</span></div>
    ${snapshot(r)}${stream(r)}
    <h3>Prueba histórica · enero de 2025 a octubre de 2026</h3>
    <div class="ten-cards">
      ${cell('Acierto de dirección',accuracy(s),count(s.hits)+' de '+count(s.n)+' · básico '+accuracy(e.long_up.basic))}
      ${cell('Filtro de beneficio neto',money(a.profit),'Con US$ 100 a 2× · V9 '+money(b.profit))}
      ${cell('Por compra con el filtro',money(a.profit/a.n,3),a.wins+' de '+a.n+' rentables')}
    </div>
    <p>El filtro descartó dos pérdidas en el periodo largo. En noviembre y hasta el 18 de diciembre igualó a V9 con ${money(e.recent_trades.probability.profit)} en seis compras. La votación ganó más en el periodo largo y solo ${money(e.recent_trades.committee.profit)} en el reciente.</p>
    <p>V9 se mantiene como referencia. Falta confirmar la mejora con datos nuevos.</p>
    ${comparison()}${months()}${selectionPanel(r)}${indicators()}
  </section>`
}
