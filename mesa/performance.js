import {labPanel} from './labview.js'
const pct=x=>(100*x).toLocaleString('es-EC',{minimumFractionDigits:1,maximumFractionDigits:1})+' %'
const dec=x=>x.toFixed(3).replace('.',',')
const ratio=(n,k)=>k?pct(n/k):'—'
const table=(columns,rows)=>'<table><thead><tr>'+columns.map(x=>'<th>'+x+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(x=>'<td>'+x+'</td>').join('')+'</tr>').join('')+'</tbody></table>'
const metric=(label,value)=>'<div><span>'+label+'</span><b>'+value+'</b></div>'
export function performancePanel(m,performance,full=false){
  const local=performance?.local,t=performance?.total,e=m?.estimate,s=m?.stats,g=m?.duel,x=m?.experiment
  const initial=full?' open':''
  let html='<div class="audit">'
  if(local){
    html+='<div class="livePairs">'+metric('En vivo · '+(m.symbol||'activo'),ratio(local.hits,local.count))+metric('Aciertos',local.hits+' / '+local.count)+metric('Supertrend',ratio(local.ref,local.count))+'</div>'
    if(local.recent.length)html+='<div class="ticks" aria-label="Direcciones resueltas, de más antigua a más reciente">'+local.recent.map(([at,ok])=>'<i class="'+(ok?'hit':'miss')+'" title="'+new Date(1000*at).toLocaleString('es-EC',{timeZone:'America/Guayaquil'})+' · '+(ok?'Acierto':'Fallo')+'">'+(ok?'✓':'×')+'</i>').join('')+'</div>'
    if(t?.count){
      const rate=t.hits/t.count
      const delta=(100*Math.abs(.76-rate)).toFixed(1).replace('.',',')
      html+='<div class="targetLine"><span>Meta global <b>&gt; 76 %</b></span><span>'+(rate>.76?'Por encima de la marca':rate===.76?'Falta superar la marca':'A '+delta+' puntos de la marca')+'</span></div>'+
        '<div class="targetTrack" aria-hidden="true"><i style="width:'+rate*100+'%"></i></div>'
    }
    if(t)html+='<details id="liveLedger"'+initial+'><summary>Todos los mercados · '+ratio(t.hits,t.count)+' ('+t.hits+'/'+t.count+')</summary>'+
      table(['Mercado','Aciertos','SMC','Supertrend'],[...performance.markets,{...t,symbol:'Total'}].map(r=>[r.symbol,r.hits+'/'+r.count,ratio(r.hits,r.count),ratio(r.ref,r.count)]))+
      '<p>'+t.logged+' registros · '+t.pending+' pendientes · '+t.excluded+' excluidos por empate, falta de estimación o probabilidad del 50 %. Se comparan las mismas horas para ambos métodos.</p>'+
      '<p>Se registra tras el inicio de la hora y se compara el cierre con el anterior. Las observaciones pueden estar relacionadas. Los aciertos miden dirección, no rentabilidad.</p></details>'
    if(local.count<60)html+='<p class="sample">Muestra pequeña · resultados provisionales</p>'
  }else html+='<p>Registro en vivo no disponible.</p>'
  if(full)html+=labPanel(m?.gravity,true)
  else if(m?.gravity)html+='<a class="ogGo" href="#gravity"><b>OpenGravity</b><span>'+(m.gravity.p!=null?pct(m.gravity.p)+' · ':'')+'Ver modelos ↓</span></a>'
  if(e?.agents&&g){
    const c=m.context
    const note=c?'<p>Agente de contexto · '+(c.p===null?'aprendizaje inicial, '+c.n+' de 24 cierres.':'estimación experimental de subida '+pct(c.p)+'. Aciertos '+c.hits+' de '+c.count+'.')+' Evalúa '+c.peers+' mercados adicionales'+(c.depth!=null?', profundidad de Coinbase y Kraken':'')+(c.odds!=null?' y Polymarket':'')+'. Se mide por separado.</p>':''
    html+='<details id="agentWeights"'+initial+'><summary>Agentes · '+(g.active?'modelo adaptativo activo':'evaluación paralela')+'</summary>'+
      '<p>Subida estimada por el modelo base '+pct(e.base)+' · Adaptativo '+pct(e.candidate)+'.</p>'+
      table(['Agente','Subida','Peso'],e.agents.map(a=>[a.name,pct(a.p),pct(a.share)]))+
      '<p>Impulso busca continuidad. Reversión mide un posible rebote. Sesión compara la misma hora y la regresión aprende de los retornos. El componente neutral modera la confianza.</p>'+
      note+'<p>'+g.count+' cierres comparables en vivo · Adaptativo '+g.wins+' aciertos · Base '+g.oldWins+' · Supertrend '+g.refWins+'. '+(g.n?'Error Brier en '+g.n+' casos · '+dec(g.brier)+' frente a '+dec(g.baseline)+'.':'')+'</p>'+
      '<p>El cambio automático exige 60 cierres comparables, más aciertos que la base y Supertrend, más del 50 % de aciertos y menor error que ambas referencias. No modifica las órdenes.</p></details>'
  }
  const trial=m?.bayes,L=local?.bayes
  if(trial&&e){
    const side=trial.p===.5||e.p===.5?'Sin dirección común':(trial.p>.5)===(e.p>.5)?'Coinciden':'Difieren'
    const weak=Math.abs(trial.p-.5)<.05&&Math.abs(e.p-.5)<.05
    html+='<details id="bayesLab"'+initial+'><summary>Bayes–Markov · '+pct(trial.p)+' de subida</summary>'+
      '<p>'+side+' · SMC estima '+pct(e.p)+' de subida. '+(weak?'Ambas probabilidades están cerca del 50 %. ':'')+'El modelo en prueba observa cómo cambia la dirección después de una o dos velas y según la posición relativa de las medias móviles.</p>'+
      table(['Condición','Subidas','Prob. ajustada'],trial.parts.map((a,i)=>[['Última vela','Dos velas','Vela y EMA 9/21'][i],a.up+'/'+a.n,pct(a.p)]))+
      '<p>Las tres muestras se solapan. Se combinan las probabilidades y se reduce la confianza según los errores anteriores.</p>'+
      (L?'<p>'+(L.count?'Comparación en vivo · Bayes–Markov '+L.hits+'/'+L.count+' y SMC '+L.base+'/'+L.count+'.':'Aún no hay cierres comparables registrados en vivo.')+' El pronóstico principal no cambia.</p>':'')+
      '<a class="researchLink" href="https://github.com/eddyflores100-lang/smc-agent/blob/main/mesa/VALIDACION.md" target="_blank" rel="noreferrer">Estudio de tres meses ↗</a></details>'
  }
  if(s)html+='<details id="pastTest"'+initial+'><summary>Prueba histórica · base '+ratio(s.hits,s.count)+'</summary>'+
    table(['Método','Aciertos','Tasa','Brier'],[s,x,m.bayesTest].filter(Boolean).map((r,i)=>[['Base','Adaptativo¹','Bayes–Markov'][i],r.hits+'/'+r.count,ratio(r.hits,r.count),dec(r.brier)]))+
    '<p>'+m.weak+' de '+s.count+' estimaciones de la base estuvieron entre el 45 % y el 55 %. Esas señales tienen poca separación del 50 %.</p>'+
    '<p>¹ Simulación secuencial sin los ajustes del registro en vivo. Cada predicción usa solo información anterior al cierre evaluado. Aquí un 50 % y un cierre plano se clasifican como sin subida. Menor Brier es mejor. Una probabilidad fija del 50 % da 0,250.</p></details>'
  return html+'</div>'
}
