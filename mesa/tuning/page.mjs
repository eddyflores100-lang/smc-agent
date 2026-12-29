import {panel11,css11} from './learn11/panel.mjs'
import {panel10,css10} from './learn10/panel.mjs'
import {leveragePanel,leverageCSS} from './leverage/panel.mjs'
import {reportShadow} from './shadow.mjs'
const nf=new Intl.NumberFormat('es-EC',{maximumFractionDigits:2,minimumFractionDigits:2})
const short=new Intl.DateTimeFormat('es-EC',{timeZone:'America/Guayaquil',month:'short',day:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'})
const percent=(n,total)=>total?nf.format(100*n/total)+' %':'—'
const dates=t=>short.format(new Date(t*1000))
function live(r){
  const h=r.minutes===60
  const ok=r.n>0
  return `<article><div class="split"><h3>${h?'1 hora':'30 minutos'}</h3><span class="pill">${h?'Filtro horario':'Árboles de decisión'}</span></div>
    <div class="big">${ok?percent(r.hits,r.n):'Sin cierres'}</div>
    <p>${ok?r.hits+' aciertos de '+r.n+' evaluaciones':r.selected?'Esperando precios de cierre':'Esperando señales del filtro'}</p>
    <div class="meter" aria-hidden="true"><i style="width:${ok?100*r.hits/r.n:0}%"></i></div>
    <dl><dt>Señales / revisiones</dt><dd>${r.selected} / ${r.checked}</dd>
        <dt>Cobertura</dt><dd>${percent(r.selected,r.checked)}</dd>
        <dt>Mejor dirección constante</dt><dd>${ok?r.constant+' / '+r.n:'—'}</dd>
        <dt>Superaron el diferencial</dt><dd>${ok?r.covered+' / '+r.n:'—'}</dd>
        <dt>Pendientes / sin cierre</dt><dd>${r.pending} / ${r.missing}</dd>
        <dt>${h?'Empates excluidos':'Laterales evaluados'}</dt><dd>${h?r.tie:r.flat}</dd>
        <dt>Sin datos de entrada</dt><dd>${r.gap}</dd>
        <dt>Semanas con resultados</dt><dd>${r.weeks} / 8</dd></dl>
    <div class="note">${r.paired?'En '+r.paired+' ventanas comunes, el candidato acertó '+r.sharedHits+' y '+(h?'el principal':'Paper30')+' acertó '+r.reference+'.':'Faltan ventanas comparables con '+(h?'el principal.':'Paper30.')}</div>
    <small>${r.last?'Última revisión el '+dates(r.last):'Aún sin revisiones en sesión abierta'}</small></article>`
}
function learning(c){
  if(!c)return '<p>Aprendizaje temporalmente sin datos.</p>'
  const cash=x=>x==null?'—':(x<0?'−':x>0?'+':'')+'US$ '+nf.format(Math.abs(x)/10)
  const actions={take:'Conservar',warmup:'Reunir datos',skip:'Omitir'}
  const bandNames=['00–06 h','06–12 h','12–18 h','18–24 h']
  const view=(name,r)=>`<div><h3>${name}</h3><div class="big">${r.n?cash(r.totalBP):'Sin cierres'}</div>
    <dl><dt>Ganadoras / cerradas</dt><dd>${r.wins} / ${r.n}</dd>
    <dt>Media por compra</dt><dd>${cash(r.meanBP)}</dd>
    <dt>Caída máxima</dt><dd>${r.n?cash(-r.drawdownBP):'—'}</dd>
    <dt>Peor racha de pérdidas</dt><dd>${r.n?r.worstStreak:'—'}</dd>
    <dt>Pendientes / sin precio</dt><dd>${r.pending} / ${r.missing}</dd></dl></div>`
  return `<div class="pair">${view('Filtro de referencia · V3',c.baseline)}${view('Filtro adaptativo · V5',c.adaptive)}</div>
    <p class="note">En ${c.missed.n} descartes evaluados se evitaron ${c.avoided} pérdidas y se dejaron pasar ${c.missed.wins} ganancias. Diferencia total frente a V3 <strong>${c.baseline.n?cash(c.deltaBP):'pendiente'}</strong>. Decisiones sin pareja ${c.unpaired}.</p>
    <h3 style="margin:20px 0 6px">Qué aprendió en los últimos 90 días</h3>
    <p>Horas de Nueva York. Boty mantiene la decisión de V3 hasta reunir ocho cierres en cada franja. Después omite señales si la media ajustada cae por debajo de −US$ 0,20. Para calcularla limita cada resultado a ±US$ 2. El saldo usa los importes completos.</p>
    ${c.bands.map(b=>`<div class="split note"><strong>${bandNames[b.band]}</strong><span>${b.n} cierres · ${cash(b.score)}</span><span class="pill">${actions[b.action]}</span></div>`).join('')}
    <p>Boty vuelve a calcular el filtro antes de cada señal. Comprueba también cómo habrían terminado las compras omitidas.</p>
    <p><strong>Revisión de los sábados · 09:00 de Quito</strong><br>${c.weekly?'Último registro el '+dates(c.weekly.checked)+'. Se revisaron '+c.weekly.baseline.n+' cierres y '+c.weekly.missed.n+' descartes con resultado.':'Todavía no se registra una revisión semanal.'}</p>
    ${c.recent.length?`<details><summary>Últimas decisiones de V5 · hora de Quito</summary>${c.recent.map(r=>`<p class="note">${dates(r.slot)} · ${actions[r.action]} · ${r.n} antecedentes<br>${r.action==='skip'?'Resultado hipotético':'Resultado simulado'} ${r.status==='closed'?cash(r.netBP):r.status==='pending'?'pendiente':'sin precio'}</p>`).join('')}</details>`:''}`
}
function protections(c){
  if(!c)return '<p>La comparación de controles no está disponible.</p>'
  const money=x=>x==null?'—':(x<0?'−':x>0?'+':'')+'US$ '+nf.format(Math.abs(x)/10)
  const names={take:'Compra simulada',drop:'Caída reciente',wide:'Diferencial relativo alto',both:'Caída y diferencial alto',
    spread:'Diferencial superior a 2 pb',drawdown:'Caída acumulada',streak:'Pausa por racha',pending:'Cierre pendiente',missing:'Falta precio de cierre'}
  const state=c.current
  const status=state.action==='take'?(c.guarded.issued?'Sin pausa':'Sin compras simuladas'):names[state.action]
  const label=r=>r.status==='closed'?money(r.netBP):r.status==='pending'?'Pendiente':'Sin precio'
  const card=(name,v)=>`<div><h3>${name}</h3><dl>
    <dt>Compras cerradas</dt><dd>${v.n}</dd>
    <dt>Media por compra</dt><dd>${money(v.meanBP)}</dd>
    <dt>Saldo</dt><dd>${v.n?money(v.totalBP):'—'}</dd>
    <dt>Caída máxima</dt><dd>${v.n?money(-v.drawdownBP):'—'}</dd>
    <dt>Peor racha</dt><dd>${v.n?v.worstStreak:'—'}</dd>
    <dt>Pendientes / sin precio</dt><dd>${v.pending} / ${v.missing}</dd>
  </dl></div>`
  return `<div class="split"><h3>Estado de la simulación</h3><span class="pill">${status}</span></div>
    <p style="margin-top:12px">Últimos siete días · ${state.streak} pérdidas seguidas · Caída desde el máximo ${money(-state.drawdown)}.${state.action==='streak'?' Pausa hasta el '+dates(state.until)+' de Quito.':''}</p>
    <div class="pair note">${card('Filtro anterior',c.baseline)}${card('Con controles',c.guarded)}</div>
    <p>Los controles bloquearon ${c.blocked.issued} de ${c.baseline.issued} compras evaluadas. Saldo hipotético de las bloqueadas ${c.blocked.n?money(c.blocked.totalBP):'pendiente de datos'}. Sin decisión registrada en ${c.unpaired}.</p>
    <p class="note">Las compras simuladas requieren un diferencial de hasta 2 puntos básicos y el cierre de la compra anterior. Tras tres pérdidas seguidas en siete días, Boty pausa 24 horas desde el último cierre con pérdida. Si la caída desde el máximo alcanza US$ 10, espera hasta que baje de ese nivel en la ventana móvil de siete días. Una compra individual puede perder más de US$ 10.</p>
    <h3 style="margin:20px 0 8px">Decisiones recientes</h3>
    <p>Hora de señal en Quito. Las compras descartadas muestran lo que habría ocurrido y no suman al saldo.</p>
    ${c.ledger.length?c.ledger.slice(0,12).map(r=>`<div class="note"><div class="split"><strong>${dates(r.slot)} · ${names[r.action]}</strong><b>${label(r)}</b></div>
    <small>${r.action==='take'?'Simulación':'Descartada'}${r.entry!=null?' · Entrada '+nf.format(r.entry)+' · Salida '+nf.format(r.exit):''}</small></div>`).join(''):'<small>Aún no hay señales. Las pruebas históricas se excluyen de este registro.</small>'}
    <p style="margin-top:16px"><a href="/mesa/spot/tuning.json">Ver registro completo en JSON</a></p>`
}
function buyPanel(c){
  if(!c)return '<p>El registro de compras no está disponible.</p>'
  const usd=v=>v==null?'—':(v<0?'−':v>0?'+':'')+'US$ '+nf.format(Math.abs(v)/10)
  function card(title,r){
    return `<div><h3>${title}</h3>
      <div class="big">${r.n?usd(r.meanBP):'Sin cierres'}</div>
      <p>Media por compra cerrada</p>
      <dl><dt>Compras con ganancia</dt><dd>${r.wins} / ${r.n}</dd>
      <dt>Saldo acumulado</dt><dd>${r.n?usd(r.totalBP):'—'}</dd>
      <dt>Media con coste extra de US$ 0,10</dt><dd>${usd(r.stressBP)}</dd>
      <dt>Caída máxima acumulada</dt><dd>${r.n?usd(-r.drawdownBP):'—'}</dd>
      <dt>Peor racha de pérdidas</dt><dd>${r.n?r.worstStreak:'—'}</dd>
      <dt>Pendientes / sin precio</dt><dd>${r.pending} / ${r.missing}</dd></dl></div>`
  }
  return `<div class="pair">${card('Compras por sesión',c.before)}${card('Con filtro adicional',c.after)}</div>
    <p class="note">El filtro conservó ${c.after.issued} de ${c.before.issued} compras. Descartó ${c.reasons.drop} por caída reciente, ${c.reasons.wide} por diferencial alto y ${c.reasons.both} por ambos motivos. Sin comparación disponible en ${c.unpaired}.</p>`
}
function compare(c){
  if(!c)return '<p>Comparación temporalmente sin datos.</p>'
  function summary(r,title){
    return `<div><h3>${title}</h3><div class="big">${r.n?percent(r.hits,r.n):'Sin cierres'}</div>
    <dl><dt>Aciertos / evaluaciones</dt><dd>${r.hits} / ${r.n}</dd>
    <dt>Mejor dirección constante</dt><dd>${r.n?Math.max(r.up,r.down)+' / '+r.n:'—'}</dd>
    <dt>Señales / elegibles</dt><dd>${r.issued} / ${c.eligible}</dd>
    <dt>Superaron el diferencial</dt><dd>${r.spreadWins} / ${r.netN}</dd>
    <dt>Media tras el diferencial</dt><dd>${r.netN?nf.format(r.meanBP)+' pb':'—'}</dd>
    <dt>Empates</dt><dd>${r.tie}</dd>
    <dt>Pendientes / sin cierre</dt><dd>${r.pending} / ${r.missing}</dd></dl></div>`
  }
  return `<div class="pair">${summary(c.original,'Filtro de árboles')}${summary(c.candidate,'Filtro por sesión')}</div>
  <p class="note">Aciertos en señales comunes ${c.common.hits} / ${c.common.n}. Solo con el filtro por sesión ${c.added.hits} / ${c.added.n}. Solo con árboles ${c.removed.hits} / ${c.removed.n}.</p>
  <p>Sin precios suficientes al inicio ${c.gaps}. Sin ambas decisiones registradas a tiempo ${c.unpaired}.</p>`
}
const study=[
  ['2025 a oct. 2026','1 h',211,366,188,368,7319],
  ['2025 a oct. 2026','30 min',1238,2415,1217,2440,19284],
  ['1 nov. a 18 dic.','1 h',7,11,6,11,558],
  ['1 nov. a 18 dic.','30 min',102,184,95,184,1251],
  ['20 a 24 dic.','1 h',1,4,2,4,62],
  ['20 a 24 dic.','30 min',11,22,11,22,138]
]
function row([date,h,hits,n,constant,total,eligible]){
  return `<tr><th scope="row">${date} <b>${h}</b></th><td>${hits} / ${n}</td><td>${percent(hits,n)}</td><td>${constant} / ${n}</td><td>${percent(total,eligible)}</td></tr>`
}
export function html(report){
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
  <meta name="theme-color" content="#0b1417"><title>Boty · Evaluación del oro</title>
  <style>
  *{box-sizing:border-box}body{margin:0;color:#edf4ef;background:#0b1417;font:16px/1.55 -apple-system,BlinkMacSystemFont,"Segoe UI",Arial,sans-serif;font-variant-numeric:tabular-nums}
  main{width:min(960px,92%);margin:auto;padding:24px 0 48px}nav,.split,footer{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap}
  nav{border-bottom:1px solid #304448;padding-bottom:16px}a{color:#f5cd7a;text-underline-offset:4px}a:hover{color:white}a:focus-visible{outline:3px solid #67dfb5;outline-offset:5px}
  small,p,dt,.note,footer{color:#b1c3c3}small,footer{font-size:13px}p{margin:5px 0 12px}h1,h2,h3,.big{line-height:1.12;letter-spacing:-.035em;margin:0;font-weight:650}
  h1{font-size:clamp(32px,5vw,48px);margin:9px 0 14px}h2{font-size:24px;margin:34px 0 13px}h3{font-size:20px}.kicker{font-weight:650;letter-spacing:.12em;color:#f5cd7a;font-size:12px;margin-top:32px}
  .pair{display:grid;grid-template-columns:1fr 1fr;gap:16px}article,.study{padding:22px;border-radius:17px;border:1px solid #2a4145;background:#112024;min-width:0}
  .pill{background:#20373a;color:#c4dbd9;padding:5px 10px;border-radius:20px;font-size:13px}.big{margin:25px 0 4px;color:#f5cd7a;font-size:34px}
  dl{font-size:14px;display:grid;grid-template-columns:auto auto;gap:7px 10px}dd{margin:0;text-align:right}dt{overflow-wrap:anywhere}
  .note{border-top:1px solid #33494b;padding-top:14px;margin:13px 0 7px;font-size:14px}.meter{height:5px;background:#294045;position:relative;margin:20px 0;border-radius:5px}
  .meter i{display:block;background:#67dfb5;height:100%}.meter:after{content:"";position:absolute;background:#f5cd7a;left:76%;width:2px;height:13px;top:-4px}
  .study p,.caption{font-size:14px}.study p:last-child{margin:0}table{border-collapse:collapse;width:100%;font-size:14px;margin-bottom:16px}td,th{text-align:right;padding:11px 4px;border-bottom:1px solid #294045}th{font-weight:500;text-align:left}thead th{color:#b1c3c3}thead th:not(:first-child){text-align:right}td:nth-child(3),b{color:#f5cd7a}b{margin-left:8px}footer{margin-top:25px}
  @media(max-width:710px){.pair{grid-template-columns:1fr}article,.study{padding:17px}table,tbody{display:block}thead{position:absolute;clip-path:inset(100%);width:1px;height:1px;overflow:hidden}
  tr{display:grid;grid-template-columns:1fr 1fr;gap:7px;border-bottom:1px solid #294045;padding:10px 0}th,td{padding:0;border:0;text-align:left}th{grid-column:1/-1}td:before{display:block;font-size:12px;color:#b1c3c3}
  td:nth-child(2):before{content:"Aciertos"}td:nth-child(3):before{content:"Tasa"}td:nth-child(4):before{content:"Dirección constante"}td:nth-child(5):before{content:"Cobertura"}}
  ${leverageCSS}
  ${css10}
  ${css11}
  </style></head><body><main><nav><a href="/mesa/spot?modo=pro">← Volver al oro</a><small>AliceLabs · Boty / XAU/USD</small></nav>
  <div class="kicker">SIMULACIÓN · ORO AL CONTADO</div><h1>Pruebas de Boty</h1>
  <p>El modelo principal sigue activo. Estas pruebas registran pronósticos por separado y no envían órdenes.</p>
  ${panel11(report.experiment)}
  ${panel10(report.probability)}
  ${leveragePanel(report.leverage)}
  <section id="aprendizaje"><h2>Aprendizaje por horario</h2>
  <p class="caption">Swissquote · Simulación de 120 días · US$ 1.000 fijos por compra. Se descuentan el diferencial y un coste adicional supuesto de US$ 0,10. Ambas versiones evalúan las mismas señales de partida.</p>
  <div class="study">${learning(report.learning)}
    <p class="note"><strong>Pruebas históricas separadas.</strong> De 2025 al 19 de octubre de 2026 el saldo pasó de +US$ 27,25 a +US$ 40,31. La peor racha aumentó de siete a nueve pérdidas. Del 1 de noviembre al 18 de diciembre la pérdida pasó de US$ 4,28 a US$ 3,46 usando el historial previo. Sin historial, ambas versiones perdieron US$ 4,28.</p>
    <a href="https://github.com/eddyflores100-lang/smc-agent/tree/main/mesa/tuning/adapt">Ver método, límites y pruebas de V5</a>
  </div></section>
  <a href="#controles">Ver controles y decisiones de compra ↓</a><h2>Seguimiento en vivo</h2>
  <p class="caption">Swissquote · Últimos 120 días · Consultado el ${dates(report.at)}, hora de Quito.</p>
  <div class="pair">${report.rows.map(live).join('')}</div>
  <p class="caption" style="margin-top:14px">La marca dorada indica la meta del 76 %. Para superarla se exigen al menos 100 cierres, ocho semanas con datos, 56 días, una cobertura del 5 %, ningún cierre perdido y más aciertos que la mejor dirección constante.</p>
  <section id="controles"><h2>Control de pérdidas por compra</h2>
  <p class="caption">Prueba paralela · US$ 1.000 fijos por compra · Entrada al minuto 5 y salida al 35. Ambas columnas descuentan el diferencial y US$ 0,10 adicionales por compra como supuesto de costes.</p>
  <div class="study">${protections(report.controls)}
    <p class="note"><strong>Prueba histórica.</strong> Al añadir los controles, el saldo de 2025 al 19 de octubre de 2026 bajó de +US$ 27,25 a +US$ 9,27. Del 1 de noviembre al 18 de diciembre pasó de −US$ 4,28 a −US$ 7,41. El modelo principal sigue igual.</p>
    <a href="https://github.com/eddyflores100-lang/smc-agent/tree/main/mesa/tuning/guard">Ver pruebas de los controles</a>
  </div></section>
  <section id="compras"><h2>Rentabilidad por compra</h2>
  <p class="caption">Simulación de US$ 1.000 por compra, sin reinvertir. Entrada al minuto 5 y salida al 35. Se paga el diferencial. No se incluyen comisiones ni deslizamiento en la media principal.</p>
  <div class="study">${buyPanel(report.buys)}
  <p><strong>El filtro sigue en prueba.</strong> En la reconstrucción de 2025 al 19 de octubre de 2026, el saldo pasó de −US$ 186,86 a +US$ 54,95 con 277 de 1.195 compras. Del 1 de noviembre al 18 de diciembre de 2026 pasó de +US$ 13,02 a −US$ 2,68 con 16 de 55 compras. Estas cifras se excluyen del seguimiento en vivo.</p>
  <a href="https://github.com/eddyflores100-lang/smc-agent/tree/main/mesa/tuning/profit">Ver pruebas de rentabilidad y riesgo</a></div></section>
  <section id="sesiones"><h2>30 minutos con entrada diferida</h2>
  <p class="caption">Simulación del minuto 5 al 35. El filtro por sesión compara los horarios de Londres y Nueva York con el movimiento del oro. Solo elige señales si coincide con la dirección de los árboles.</p>
  <div class="study">${compare(report.comparison)}
  <p>La media incluye el diferencial de compra y venta y los empates. Un punto básico (pb) equivale al 0,01 %. El acierto excluye empates. Faltan comisiones y deslizamiento.</p>
  <p><strong>Resultados históricos.</strong> De 2025 a octubre de 2026, el acierto pasó del 51,95 % al 54,75 %. De noviembre al 18 de diciembre bajó del 56,52 % al 51,58 %. En ambos períodos los dos filtros perdieron en promedio tras el diferencial. El modelo principal sigue igual.</p>
  <a href="https://github.com/eddyflores100-lang/smc-agent/tree/main/mesa/tuning/followup">Consultar pruebas y límites</a></div></section>
  <h2>Pruebas con precios anteriores</h2><div class="study">
  <table><thead><tr><th>Período y horizonte</th><th>Aciertos</th><th>Tasa</th><th>Dirección constante</th><th>Cobertura</th></tr></thead><tbody>${study.map(row).join('')}</tbody></table>
  <p>Entrenamiento de 2020 a 2023 y filtros fijados en 2024. Dukascopy aporta los datos hasta el 19 de octubre de 2026 y la segunda muestra de noviembre y diciembre. El último bloque reproduce precios de Swissquote de diciembre de 2026. Ninguna reconstrucción suma aciertos en vivo.</p>
  <p>La cobertura histórica usa las ventanas con datos suficientes. De las 368 señales horarias del primer bloque, dos terminaron en empate. De las 2.440 de media hora, 25 quedaron sin un cierre válido.</p>
  <p>El filtro horario conserva o descarta la dirección del modelo técnico. Se mide desde el minuto 5 hasta el 65. El modelo de media hora distingue subidas, bajadas y movimientos laterales de hasta 0,5 puntos básicos.</p>
  <p>En 184 casos de noviembre y diciembre, el nuevo modelo de media hora acertó 102 y Paper30 acertó 63. Al contar solo los 135 en los que Paper30 eligió una dirección, fueron 72 frente a 63. Con cinco minutos de retraso, el nuevo modelo perdió en promedio 1,68 puntos básicos por señal después del diferencial, sin comisiones.</p>
  </div><footer><a href="/mesa/spot/tuning.json">Ver datos del seguimiento</a><a href="https://github.com/eddyflores100-lang/smc-agent/actions/runs/52007431077">Verificar prueba histórica</a></footer>
  </main></body></html>`
}
export async function tuningResponse(db,path,headers){
  try{
    const report=await reportShadow(db)
    if(path.endsWith('.json'))return Response.json(report,{headers})
    return new Response(html(report),{headers:{...headers,'Content-Type':'text/html; charset=utf-8'}})
  }catch{return Response.json({error:'Seguimiento no disponible temporalmente.'},{status:503,headers})}
}
