const fmt=(v,n=1)=>Number.isFinite(v)?v.toLocaleString('es-EC',{minimumFractionDigits:n,maximumFractionDigits:n}):'—'
const pct=v=>Number.isFinite(v)?fmt(v*100)+' %':'—'
const rate=(a,b)=>b?pct(a/b):'—'
const sign=v=>v===1?'Alcista':v===-1?'Bajista':'Sin evento'
const stamp=v=>new Date(v*1000).toLocaleString('es-EC',{timeZone:'America/Guayaquil',day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit',hour12:false})
const esc=v=>String(v).replace(/[&<>"']/g,k=>'&#'+k.charCodeAt(0)+';')
const list=(key,val)=>'<div class="ogLine"><span>'+key+'</span><b>'+val+'</b></div>'
const part=(id,label,body,full)=>'<details id="'+id+'"'+(full?' open':'')+'><summary>'+label+'</summary>'+body+'</details>'
function grid(headers,rows){
  return '<table><thead><tr>'+headers.map(h=>'<th>'+h+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(c=>'<td>'+c+'</td>').join('')+'</tr>').join('')+'</tbody></table>'
}
export function labPanel(g,full=false){
  if(!g)return ''
  const spot=!g.results&&String(g.reason).includes('Oro spot')
  if(typeof document!=='undefined'){
    const link=document.getElementById('simLink')
    if(link)link.href='/mesa/simulador.html?s='+(spot?'XAUUSD':encodeURIComponent(g.replay?.asset||'XAUUSD'))
  }
  const header='<div class="ogName"><strong>OpenGravity</strong><small>EN PRUEBA</small></div>'
  if(!g.results)return '<section class="og">'+header+'<p>'+esc(g.reason)+'</p>'+(spot?'<gold-study></gold-study>':dailyTest(g.replay,full))+'</section>'
  const {prediction:q,weights:w,results:r,market:m,daily,technical:t,mc,live}=g
  const base=r.pool
  const models=['XGBoost','LightGBM','CatBoost','LSTM']
  let html='<section class="og"><div class="ogHero">'+header
  html+=q?'<div class="ogScore"><div><span>Subida · 1 h</span><b>'+pct(g.p)+'</b></div><div><span>Coincidencia</span><b>'+g.agreement+' / 4</b></div><div><span>Régimen</span><b>'+(g.stress>.5?'Volátil':'Calmo')+'</b></div></div>':'<p>'+esc(g.reason)+'</p>'
  if(q)html+='<div class="ogBar"><i style="width:'+100*g.p+'%"></i></div><p class="ogStatus">'+(g.signal?'Señal en simulación':'Sin señal · '+esc(g.filters[0]))+'</p>'
  html+='</div><div class="ogTables">'+dailyTest(g.replay,full)
  if(g.trial){
    html+=part('ogNeural','Redes neuronales · en evaluación',
      list('Subida en una hora',pct(g.trial.p))+list('Red densa',pct(g.trial.dense))+
      list('Red temporal',pct(g.trial.conv))+list('Cierres usados para el ajuste',fmt(g.trial.n,0))+
      '<p>La combinación aprende de los errores ya resueltos. Se mide por separado y no envía órdenes. Consulta el simulador para ver el detalle.</p>',full)
  }
  if(q){
    let votes=grid(['Modelo','Subida','Peso'],models.map((k,i)=>[k,pct(q[k]),pct(w[i])]))
    votes+='<p>El conjunto de cuatro modelos aporta el 65 %. SMC, Bayes–Markov y el contexto disponible aportan el resto. El peso individual cambia con el error de cada modelo.</p>'
    votes+=list('Régimen de alta volatilidad',pct(g.stress))
    if(daily)votes+=list('Subida diaria · referencia',pct(daily.p))
    if(mc)votes+=list('Retorno a 4 h · P10 a P90',pct(mc.p10)+' a '+pct(mc.p90))+
      '<p>Monte Carlo · 1.024 escenarios a partir de '+mc.samples+' bloques de cuatro horas. El rango no garantiza un resultado.</p>'
    if(g.filters.length)votes+='<p><b>Filtros activos</b></p><ul>'+g.filters.map(f=>'<li>'+esc(f)+'</li>').join('')+'</ul>'
    votes+='<p>'+(g.loggedAt?'Registrado a las '+stamp(g.loggedAt)+' de Quito.':'Lectura actual, sin registro cerrado para esta hora.')+' El ajuste de contexto comienza tras 24 cierres. Completados '+g.earlier+'.</p>'
    html+=part('ogVotes','Modelos y riesgo',votes,full)
  }
  let test='<p>'+fmt(g.bars,0)+' velas de una hora. Se reservaron las últimas '+fmt(base.n,0)+' observaciones válidas para probar los modelos.</p>'
  test+=grid(['Prueba','Aciertos','Tasa','Brier'],[...models,'pool'].map(k=>[k==='pool'?'Media':k,fmt(r[k].hits,0),rate(r[k].hits,r[k].n),fmt(r[k].brier,4)]))
  test+=list('Siempre sin subida',rate(g.down,base.n))+list('Mayoría del entrenamiento',rate(g.reference,base.n))
  if(Number.isFinite(g.flat))test+=list('Media sin cierres planos',rate(g.dirHits,base.n-g.flat))
  test+='<p>Media simple de los cuatro modelos. La proyección actual incorpora otras señales y se evalúa por separado.</p>'
  test+=list('Señales con umbral del 55 %',base.selected+' / '+base.n)+list('Aciertos de dirección',rate(base.wins,base.selected))+
    list('Coste por operación',g.fee+' pb')+list('Retorno neto simulado',pct(base.netReturn))+list('Caída máxima simulada',pct(base.drawdown))
  test+='<p>Simulación de cierre a cierre con reinversión, sin apalancamiento y coste fijo de ida y vuelta. Un punto básico equivale al 0,01 %. Un precio plano cuenta como sin subida en la tasa binaria. El registro en vivo excluye los empates.</p>'
  test+=list('Cierres en vivo',live.settled+' / '+live.logged)+list('Aciertos comparables',live.count?live.hits+' / '+live.count:'En espera')+list('Señales en simulación',live.signals)
  if(live.signals)test+=list('Resultado neto acumulado',pct(live.net))
  test+='<p>Prueba desde '+stamp(g.testStart)+' hasta '+stamp(g.testEnd)+'. Entrenamiento actualizado el '+stamp(g.created)+' de Quito.</p>'
  html+=part('ogEvaluation','Prueba histórica y costes',test,full)
  let context=''
  if(t){
    context+=list('Barrido de liquidez',sign(t.sweep))+list('Desequilibrio de tres velas',sign(t.gap))+list('Ruptura de 20 velas',sign(t.impulse))
    if(t.block)context+=list('Última vela contraria',fmt(t.block[0],4)+' – '+fmt(t.block[1],4))
    if(t.volume!=null)context+=list('Volumen / media de 20',fmt(t.volume,2)+' ×')
  }
  const n=m.news
  if(n){
    context+=list('Titulares recientes',(n.n||'Sin titulares verificados'))+list('Tono financiero',n.sentiment==null?'Sin dato':fmt(n.sentiment,2))+list('Riesgo geopolítico · menciones',n.n?n.geopolitics:'Sin dato')+list('Google Trends · temas afines',n.trends??'Sin dato')
    if(n.n)context+='<p>'+Object.entries(n.sources).map(([k,v])=>esc(k)+' '+Number(v)).join(' · ')+'. El tono va de −1 a +1. Los temas de Trends son coincidencias de la lista pública de EE. UU.</p>'
  }
  if(m.cot)context+=list('CFTC · '+esc(m.cot.day),pct(m.cot.net))+'<p>Posición neta no comercial sobre interés abierto. No identifica operadores individuales.</p>'
  context+=list('FRED · diferencial 10–2 años',m.fred?fmt(m.fred.value,2)+' pp':'Sin dato')
  if(m.vix)context+=list('VIX · referencia',fmt(m.vix.value,2))
  context+=list('GDELT',m.gdeltAvailable?'Disponible':m.gdeltAvailable===false?'Sin respuesta':'Sin verificar')
  if(m.tape)context+=list(esc(m.tape.source)+' · operaciones ≥ 100.000 USD',m.tape.large+' / '+m.tape.count)+list('Fracción del volumen observado',pct(m.tape.share))+'<p>Últimas transacciones disponibles en 15 minutos. Su tamaño no permite identificar una cartera.</p>'
  if(m.cme)context+=list('Futuro BTC · CME',fmt(m.cme.value,2)+' USD')
  if('binance' in m){
    for(const [id,label] of [['binance','Binance'],['bybit','Bybit'],['krakenFutures','Kraken Futures']]){
      const v=m[id]
      context+=list(label,v?fmt(v.funding*100,4)+' %':esc(m.issues?.[id]||'Sin dato'))
      if(v)context+=list('Interés abierto · '+label,fmt(v.oi,1))
    }
    context+=list('Deribit · DVOL',m.dvol?fmt(m.dvol,1):esc(m.issues?.dvol||'Sin dato'))
    context+='<p>Los futuros muestran financiación e interés abierto en las unidades de cada mercado. Los datos ausentes se omiten.</p>'
  }
  context+=list('Finnhub',m.finnhub?m.finnhub.n+' titulares':m.finnhubConfigured?'Sin respuesta':'Sin clave')
  if(m.asOf)context+='<p>Contexto diario actualizado el '+stamp(m.asOf)+' de Quito.</p>'
  html+=part('ogContext','Contexto y fuentes',context,full)
  if(q&&g.evidence)html+=part('ogAnalysts','12 agentes de análisis',agents(g),full)
  return html+'</div></section>'
}

function agents(g){
  const {market:m,evidence:e,technical:t}=g
  const n=m.news
  const relation=g.peers?.[0]
  const note=(label,value)=>list(label,value==null?'Sin dato':esc(value))
  return '<p>Estos módulos procesan datos y contrastan hipótesis. Sus resultados no son votos independientes.</p>'+
    note('Técnico',g.agreement+' de 4 coinciden')+
    note('Estructura',t?sign(t.impulse||t.sweep||t.gap):null)+
    note('Macroeconomía',m.fred?'10–2 años · '+fmt(m.fred.value,2)+' pp':null)+
    note('Geopolítica',n?.n?n.geopolitics+' de '+n.n+' titulares':null)+
    note('Sentimiento',n?.sentiment==null?null:fmt(n.sentiment,2))+
    note('Grandes operaciones',m.tape?pct(m.tape.share)+' del volumen':m.cot?'CFTC · '+pct(m.cot.net):null)+
    note('Volatilidad','Régimen alto · '+pct(g.stress))+
    note('Correlaciones',relation?relation.symbol+' · '+fmt(relation.r,2)+' ('+relation.n+' h)':null)+
    note('Probabilístico','Bayes · '+pct(e.bayes))+
    note('Competencia',e.competition!=null?'Polymarket · '+pct(e.competition):e.trend?'Supertrend · '+sign(e.trend):null)+
    note('Auditor',g.filters.length+' filtros activos')+
    note('Director',g.signal?'Solo simulación':'Abstención')+
    '<p>Las correlaciones se calculan al registrar la hora, con un mínimo de 30 retornos simultáneos. Una correlación no prueba causalidad.</p>'
}

const chosen=new Map()
const decimals=s=>['EURUSD','GBPUSD'].includes(s)?5:2
function comparePrice(row,s){
  const val=v=>fmt(v,decimals(s))
  const hit=(row.predicted-row.base)*(row.actual-row.base)
  return '<div class="dayExample"><p>'+esc(row.origin)+' → '+esc(row.day)+'</p>'+
    list('Cierre inicial',val(row.base))+list('Proyección',val(row.predicted))+list('Cierre real',val(row.actual))+
    list('Error · previsto − real',val(row.error))+list('Dirección',hit>0?'Acertada':hit<0?'Fallida':'Empate')+
    (Number.isFinite(row.lo)?list('Rango estimado 80 %',val(row.lo)+' a '+val(row.hi)):'')+
    (Number.isFinite(row.unadjusted)?list('Antes de corregir el sesgo',val(row.unadjusted)):'')+
    list('Regresión técnica',val(row.withoutMacro))+list('Con contexto',val(row.withMacro))+'</div>'
}
export function dailyTest(d,full){
  if(!d)return '<p>Histórico diario pendiente de verificación.</p>'
  const s=d.asset,f=v=>fmt(v,decimals(s)),a=d.all,b=d.recent,n=d.next
  const accepted=d.fresh&&a.mae<a.baseline&&b.mae<b.baseline
  const current=chosen.get(s)||d.january.find(x=>x.day==='2024-01-29')||d.latest
  const explanation=s==='XAUUSD'?'Futuros de oro en USD por onza. El precio al contado puede diferir.':s==='NAS100'?'Futuros del Nasdaq 100 en puntos.':'Valores del proveedor por sesión.'
  let h='<p><b>'+esc(d.ticker)+'</b> · '+explanation+' '+fmt(d.bars,0)+' cierres desde '+esc(d.first)+'.</p>'
  h+=list('Última sesión de la muestra',esc(n.origin))+list('Cierre de referencia',f(n.base))+
    list('Siguiente cierre · simulación',f(n.price))+list('Rango central del 80 %',f(n.low)+' a '+f(n.high))+
    list('Corrección del sesgo',fmt(n.biasBP,2)+' pb')
  h+='<p>'+(accepted?'El precio aporta contexto al aprendizaje horario.':'El precio queda en evaluación hasta mejorar el error histórico y el de las últimas 252 sesiones.')+' El rango usa errores pasados. Esta reconstrucción puede calcularse después de abrir la sesión siguiente.</p>'
  h+='<form class="replayPick" data-market="'+esc(s)+'"><label>Simular una fecha<input type="date" name="day" min="'+esc(d.start)+'" max="'+esc(d.end)+'" value="'+esc(current.day)+'" required></label><button type="submit">Comparar</button></form><div role="status" aria-live="polite">'+comparePrice(current,s)+'</div>'
  h+='<p>Cada pronóstico utiliza solo cierres anteriores. El ajuste mensual reentrena las regresiones y los árboles. Los errores ya observados corrigen el sesgo y los pesos para la sesión siguiente.</p>'
  h+=list('Evaluación desde',esc(d.start))+list('Pronósticos',fmt(a.n,0))+list('Dirección sin empates',a.hits+' / '+a.calls+' · '+rate(a.hits,a.calls))+list('Siempre al alza',rate(a.up,a.calls))+
    list('Error absoluto medio',f(a.mae))+list('Repetir el último cierre',f(a.baseline))+list('Error porcentual medio absoluto',fmt(a.mape*100,2)+' %')+
    list('Cobertura del rango',pct(a.cover))+list('Error medio · últimas 252',f(b.mae))+list('Referencia · últimas 252',f(b.baseline))
  if(a.binary)h+=list('Clasificador · probabilidad de subida',pct(n.pUp))+list('Brier del clasificador',fmt(a.binary.brier,4))+
    '<p>La dirección del precio y el clasificador son pruebas distintas. El clasificador solo participa en el ajuste horario si su error Brier es inferior a 0,25 en el historial y en las últimas 252 sesiones.</p>'
  if(d.forward)h+=list('Seguimiento diario · resueltos',d.forward.n)+list('Pendientes',d.forward.pending)+list('Error en seguimiento',f(d.forward.mae))
  h+=part('ogYears','Resultados por año',grid(['Año','Aciertos','Tasa','Error'],Object.entries(d.years).reverse().map(([year,r])=>[esc(year),r.hits+'/'+r.calls,rate(r.hits,r.calls),f(r.mae)]))+'<p>Los empates quedan fuera de la dirección. El error incluye todas las sesiones válidas.</p>',false)
  const events=d.events.map(r=>'<p><b>'+esc(r.event)+' · '+esc(r.label)+'</b></p>'+comparePrice(r,s)).join('')
  h+=part('ogEvents','Conflictos y riesgo geopolítico','<p>Fechas de referencia. Se toma el primer cierre posterior a cada noticia para proyectar la sesión siguiente. La coincidencia temporal no prueba la causa del cambio.</p>'+
    (d.shock?list('Riesgo alto · sesiones',d.shock.n)+list('Dirección acertada',rate(d.shock.hits,d.shock.calls))+list('Error absoluto medio',f(d.shock.mae)):'')+
    '<p>Riesgo alto cuando la media de siete días del índice GPR supera el percentil 90 de las 252 sesiones previas. Se aplica un retraso de diez días por publicación.</p>'+events,false)
  h+=part('ogAttribution','Qué aportó cada modelo',grid(['Método','Error en pb'],[['Técnico','technical'],['Con contexto','multi'],['Árboles','forest'],['Promedio histórico','drift'],['Combinación inicial','raw'],['Con corrección','bp']].map(([k,v])=>[k,fmt(a.errorsBP[v],3)]))+
    '<p>Menor error absoluto en puntos básicos indica mejor precisión relativa. Los archivos históricos pueden incluir revisiones y cambios de contrato. La simulación diaria no mide ganancias.</p>'+
    '<p>Series incorporadas · '+Object.keys(d.sources).map(esc).join(', ')+'. GPR de Caldara e Iacoviello (2022), <a href="https://www.matteoiacoviello.com/gpr.htm" target="_blank" rel="noopener noreferrer">Measuring Geopolitical Risk</a>, CC BY. Descarga del '+esc(new Date(d.created*1000).toISOString().slice(0,10))+'.</p>',false)
  return part('ogDaily','Simulador diario · '+fmt(a.n,0)+' pruebas',h,full)
}
if(typeof document!=='undefined')document.addEventListener('submit',async event=>{
  const form=event.target
  if(!form.matches('form.replayPick'))return
  event.preventDefault()
  const s=form.dataset.market,day=form.elements.day.value
  const status=form.nextElementSibling
  form.dataset.request=day
  status.textContent='Buscando la sesión…'
  try{
    const res=await fetch('/mesa/session?'+new URLSearchParams({s,day}))
    const r=await res.json()
    if(day!==form.dataset.request)return
    if(!res.ok){status.textContent=r.error||'Sin datos';return}
    if(r.closed){status.textContent='Fecha sin cierre verificado.'+(r.following?' Siguiente sesión disponible el '+r.following+'.':'');return}
    chosen.set(s,r)
    status.innerHTML=comparePrice(r,s)
  }catch{status.textContent='No se pudo consultar el histórico. Intenta de nuevo.'}
})

export function goldStudy(o){
  const source='https://github.com/eddyflores100-lang/smc-agent/blob/6f0d3aca18aa7883f7c9a80cf790eb68738ffda3/mesa/lab/gold/MARKET_REPLAY_2023_2026.md'
  let h='<p><b>Al contado · cuatro horas</b></p><p>1.703 pronósticos entre junio de 2023 y septiembre de 2026. La estrategia perdió después de costes en los cuatro periodos.</p>'
  h+=grid(['Año','Casos','Acierto','Error USD'],[['2023*',297,'54,88 %','5,84'],[2024,513,'49,12 %','7,96'],[2025,511,'48,14 %','13,93'],['2026*',382,'52,88 %','26,64']])
  h+='<p>* Años parciales · <a href="'+source+'">Estudio original de AliceLabs</a></p>'
  if(!o)return h
  const a=o.all
  let daily='<p>Oro al contado · precio medio entre compra y venta al final de la sesión de Nueva York. Datos de Dukascopy del '+esc(o.first)+' al '+esc(o.last)+'.</p>'
  daily+=list('Minutos emparejados',fmt(o.minutes,0))+list('Pronósticos diarios',fmt(a.n,0))+
    list('Dirección del precio',rate(a.hits,a.calls))+list('Siempre al alza',rate(a.up,a.calls))+
    list('Error medio absoluto · USD',fmt(a.mae,2))+list('Repetir el cierre · USD',fmt(a.baseline,2))
  daily+=comparePrice(o.sample,'XAUUSD')
  if(o.live){
    daily+='<p><b>Prueba prospectiva · Gold API</b></p><p>Modelo reducido entrenado con cinco variaciones diarias y volatilidad. La fuente y el cierre difieren del estudio histórico. Se evalúa por separado.</p>'
    daily+=list('Cierres resueltos',o.live.n)+list('Error medio · USD',fmt(o.live.mae,2))+list('Referencia sin cambio',fmt(o.live.reference,2))
    if(o.live.pending)daily+=list('Estimación pendiente',fmt(o.live.pending.price,2))+'<p>Registrada el '+stamp(o.live.pending.issued)+' de Quito.</p>'
    else daily+='<p>Sin pronóstico pendiente. Solo se aceptan cierres confirmados y una estimación temprana por sesión.</p>'
  }
  daily+='<p>El índice GPR de <a href="https://www.matteoiacoviello.com/gpr.htm">Caldara e Iacoviello (2022)</a> se usa con rezago. Se excluyen horarios abreviados o sin suficientes cotizaciones.</p>'
  daily+=part('spotYears','Resultados por año',grid(['Año','Aciertos','Tasa','Error'],Object.entries(o.years).reverse().map(([year,r])=>[esc(year),r.hits+'/'+r.calls,rate(r.hits,r.calls),fmt(r.mae,2)])),false)
  daily+=part('spotEvents','Sesiones tras conflictos',o.events.map(r=>'<p>'+esc(r.event)+' · '+esc(r.label)+'</p>'+comparePrice(r,'XAUUSD')).join('')+'<p>Los acontecimientos sirven de referencia temporal. La comparación no demuestra causalidad.</p>',false)
  return daily+part('spotFour','Estudio anterior · cuatro horas',h,false)
}
if(typeof customElements!=='undefined'&&!customElements.get('gold-study')){
  let cached
  customElements.define('gold-study',class extends HTMLElement{
    async connectedCallback(){
      this.innerHTML='<a class="ogGo" href="/mesa/simulador.html?s=XAUUSD">Simulador de oro · contado y futuros ↗</a>'
      try{
        cached??=fetch('/mesa/daily?s=XAUUSD').then(r=>{if(!r.ok)throw Error();return r.json()})
        const {daily,spot}=await cached
        if(!this.isConnected)return
        this.insertAdjacentHTML('beforeend',part('ogSpot','Estudios de oro al contado',goldStudy(spot),false)+'<p><b>Laboratorio separado · futuros GC=F</b></p>'+dailyTest(daily,false))
      }catch{cached=null}
    }
  })
}
