import {pairedPanel,wireLedger} from './paired-view.js'
import {spotReport} from './neural-view.js'
import {scores,run,hourlyRun} from './fusion-scores.js'
const num=(x,d=2)=>Number.isFinite(x)?x.toLocaleString('es-EC',{minimumFractionDigits:d,maximumFractionDigits:d}):'—'
const pct=x=>Number.isFinite(x)?num(100*x)+' %':'—'
const small=t=>'<p>'+t+'</p>'
const asset={SPOT:'Contado · día',SPOT4H:'Contado · 4 h',SPOT1H:'Contado · 1 h',XAUUSD:'Futuros · día',BTCUSD:'Bitcoin',EURUSD:'EUR/USD',GBPUSD:'GBP/USD',NAS100:'Nasdaq'}
const names={Session:'Frecuencia por hora',specialist:'CatBoost por sesión',Logit:'Regresión logística',KNN:'Vecinos cercanos',Prior:'Frecuencia histórica',pool:'Mezcla por error',stack:'Combinador logístico'}
const table=(head,rows)=>'<table><thead><tr>'+head.map(c=>'<th scope="col">'+c+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(v=>'<td>'+v+'</td>').join('')+'</tr>').join('')+'</tbody></table>'
const part=(title,body)=>'<details><summary>'+title+'</summary>'+body+'</details>'
function bar(title,score,active=false){
  if(!Number.isFinite(score))return ''
  return '<div class="ft-row"><span>'+title+'</span><b>'+pct(score)+'</b></div><div aria-hidden="true" class="ft-track"><i class="'+(active?'main':'')+'" style="width:'+Math.min(100,100*score)+'%"></i></div>'
}
function result(o){
 const hourly=o.horizon==='1h',a=o.all,c=o.selected,s=o.simulation,price=o.price
 const dp=['EURUSD','GBPUSD'].includes(o.name)?6:2
 const amp=(val)=>num(val,dp)
 const selection=c.n?c.hits+' de '+c.n+' · '+pct(c.rate):'Sin casos'
 const start=o.first.split('-').reverse().join('/'),end=o.last.split('-').reverse().join('/')
 const margin=o.liftVsUp.map(v=>num(v*100,1)).join(' a ')
 const row=(key,r)=>[key,r.n?r.hits+'/'+r.n:'—',pct(r.rate),pct(r.up/r.n)]
 let body=small(start+' – '+end+' · '+(hourly?'Oro al contado, intervalos de una hora':s?'Oro al contado, intervalos de cuatro horas':'Dirección del cierre diario')+'.')
 body+='<div class="ft-result"><div><div class="ft-small">Acierto direccional</div><strong class="ft-score">'+pct(a.rate)+'</strong>'+
  small(num(a.hits,0)+' aciertos en '+num(a.n,0)+' cambios de precio. ' +num(o.flat,0)+' empates excluidos.')+
  small('Intervalo estimado al 95 % · '+pct(o.interval[0])+' a '+pct(o.interval[1]))+'</div><div>'+
  bar('Fusión',a.rate,true)+(a.oldPrice!=null?bar('Modelo anterior · precio',a.oldPrice/a.n)+bar('Modelo anterior · clasificador',a.oldProb/a.n):'')+
  bar('Siempre al alza',a.up/a.n)+(a.up<a.n/2?bar('Siempre a la baja',1-a.up/a.n):'')+small('La marca vertical indica la meta del 70 %.')+'</div></div>'
 if(s)body+=small('Resultado neto medio de las señales seleccionadas · '+num(s.averageBP,2)+' puntos básicos por operación simulada, después del diferencial y un punto básico de coste adicional.')
 if(c.n&&c.n<30)body+=small('Solo '+c.n+' señales seleccionadas de '+a.n+'. Esta tasa es muy sensible a unos pocos aciertos o errores.')
 body+=part('Señales seleccionadas · '+selection,small(c.n?'El filtro cubrió '+pct(c.n/a.n)+' de las variaciones. Predecir siempre una subida en esas mismas fechas habría acertado '+pct(c.up/c.n)+'.':'No hubo coincidencias suficientes.')+
  small(hourly?'Un segundo modelo aprende cuándo falla la combinación. Se exige un mínimo de cuatro votos de cinco y un umbral de calidad calculado en 2023.':'Se exigen al menos cinco de seis votos en la dirección final y una distancia de '+num(o.threshold*100,2)+' puntos o más respecto al 50 %. El umbral se fijó con datos de 2021 a 2023.')+
  (o.extension?small('Control adicional en octubre–diciembre de 2026 · '+(o.extension.selected.n?o.extension.selected.hits+' de '+o.extension.selected.n+' señales acertadas.':'Sin señales seleccionadas.')):'')+
  small('Casos con probabilidad estimada del 70 % o más en una dirección · '+o.over70.n+(o.over70.n?' con '+o.over70.hits+' aciertos.':'.'))+
  (s?small('De '+s.n+' operaciones simuladas, '+s.win+' terminaron positivas. Resultado medio · '+num(s.averageBP,2)+' puntos básicos. Entrada un minuto después, con diferencial y un punto básico extra. Se incluyen los cierres planos.'):small('La simulación diaria mide pronósticos. No descuenta costes de negociación.')))
 body+=part('Resultados por año',table(['Periodo','Aciertos','Tasa','Al alza'],Object.entries(o.annual).map(([year,v])=>row(year,v.all)))+
  small('La última columna indica cuántas veces habría acertado la regla de pronosticar siempre una subida. El último año llega al '+end+'.')+
  small('Diferencia de acierto de la fusión frente a esa regla · intervalo estimado del 95 % entre '+margin+' puntos porcentuales.')+
  (o.extension?small('Comprobación adicional desde octubre de 2026 hasta el '+o.extension.last+' · '+o.extension.all.hits+' de '+o.extension.all.n+' ('+pct(o.extension.all.rate)+'). Se muestra por separado.'):''))
 body+=part('Señales por año',table(['Periodo','Aciertos','Tasa','Al alza'],Object.entries(o.annual).map(([year,v])=>row(year,v.selected)))+
  small('Cada fila incluye únicamente las fechas que pasaron el filtro. La última columna aplica la regla alcista a esas mismas fechas.'))
 body+=part('Qué aporta cada modelo',table(['Método','Acierto','Brier',...(hourly?[]:['Peso¹'])],Object.entries(o.experts).map(([k,v])=>[names[k]||k,pct(v.hits/a.n),num(v.brier,4),...(hourly?[]:[pct(v.weight)])]).concat([['Fusión',pct(a.rate),num(a.brier,4),...(hourly?[]:['—'])]]))+
  small(hourly?'El combinador logístico aporta el 65 % y el promedio de cinco modelos el 35 %. Los expertos se reentrenan cada año.':'¹ Peso medio en la mezcla por error, que aporta el 55 % de la probabilidad final. El combinador logístico aporta el 45 % restante. Ambos usan los mismos seis modelos.')+
  small('Un Brier menor indica menos error en las probabilidades. Una probabilidad fija de 50 % obtiene 0,25.'+(hourly?'':' Cambios detectados por ADWIN · '+o.drifts+'.'))+
  small(hourly?'El filtro de fiabilidad aprendió con los resultados de 2020 a 2022. El estudio anterior de una hora usó otros horarios y fechas.':'La prueba avanza en orden temporal. Cada trimestre se vuelven a ajustar los modelos con observaciones ya resueltas. Las series externas pueden incluir revisiones.'))
 body+=part('Error del precio',table(['Método','Error medio absoluto'],[['Fusión',amp(price.mae)],...(price.old==null?[]:[['Modelo anterior',amp(price.old)]]),['Repetir el cierre',amp(price.same)]])+
  small('Unidades del instrumento. Para el oro, dólares por onza. Los errores de precio incluyen empates.')+
  (o.example?small('Del '+o.example.origin+' al '+o.example.day+' · pronóstico '+amp(o.example.forecast)+', cierre real '+amp(o.example.actual)+'.'):'')+
  small('Observaciones sin resultado verificado en el tramo · '+num(o.missing,0)+'.'))
 return body
}
export function renderFusion(box,key){
 const options=(key==='XAUUSD'?['SPOT','SPOT1H','SPOT4H','XAUUSD']:[key]).filter(k=>scores[k])
 if(!options.length)return
 const selected=new URLSearchParams(location.search).get('estudio')
 const id=options.includes(selected)?selected:key==='XAUUSD'?'SPOT1H':options[0]
 const controls=options.length>1?'<div class="ft-tabs" role="group" aria-label="Instrumento y plazo">'+options.map(n=>'<button type="button" data-choice="'+n+'">'+asset[n]+'</button>').join('')+'</div>':''
 box.innerHTML='<div class="ft-head"><h2>Fusión de modelos</h2><span class="ft-tag">PRUEBA HISTÓRICA</span></div>'+controls+
   '<div aria-live="polite" id="fusionResults"></div><div class="ft-source"><span>Estudio sin órdenes</span><a href="https://github.com/eddyflores100-lang/smc-agent/blob/main/mesa/resultados-fusion.csv" target="_blank" rel="noopener noreferrer">Pruebas anteriores ↗</a><a id="runLink" target="_blank" rel="noopener noreferrer">Ejecución anterior ↗</a></div>'
 const buttons=box.querySelectorAll('[data-choice]')
 const draw=k=>{
   for(const b of buttons)b.setAttribute('aria-pressed',String(b.dataset.choice===k))
   box.querySelector('#fusionResults').innerHTML=k==='SPOT1H'?pairedPanel(new URLSearchParams(location.search).get('periodo'))+part('Primera fusión neuronal · detalle',spotReport())+part('Estudio anterior · cinco modelos',result(scores[k])):result(scores[k])
   if(k==='SPOT1H')wireLedger(box.querySelector('#fusionResults'))
   box.querySelector('#runLink').href='https://github.com/eddyflores100-lang/smc-agent/actions/runs/'+(k==='SPOT1H'?hourlyRun:run)
 }
 for(const b of buttons)b.addEventListener('click',()=>draw(b.dataset.choice))
 draw(id)
 box.hidden=false
}
