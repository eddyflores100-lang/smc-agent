import {study,examples} from './review-data.js'
import {percent,localTime} from './guide-core.js'
const num=(x,d=0)=>Number.isFinite(x)?x.toLocaleString('es-EC',{minimumFractionDigits:d,maximumFractionDigits:d}):'—'
const score=x=>x.n?percent(x.hits/x.n):'—'
const text=t=>'<p>'+t+'</p>'
const details=(t,b)=>'<details><summary>'+t+'</summary>'+b+'</details>'
const table=(head,rows)=>'<table><thead><tr>'+head.map(h=>'<th scope="col">'+h+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr><th scope="row">'+r[0]+'</th>'+r.slice(1).map(c=>'<td>'+c+'</td>').join('')+'</tr>').join('')+'</tbody></table>'
const keys=['prior','neural','adaptive','hybrid']
const labels=['Original','Redes','Ajuste mensual','Combinación']
const sizes=(x)=>num(x.hits)+' de '+num(x.n)
const date=t=>t.split('-').reverse().join('/')

export function blockReason(block){
  if(!block?.hybrid?.n)return 'Muestra pendiente'
  if(block.hybrid.sim.averageBP<=0)return 'El resultado simulado tras costes fue negativo o nulo.'
  if(block.hybrid.hits<=Math.max(block.up,block.n-block.up))return 'La tasa no superó la de predecir siempre la dirección más frecuente.'
  return 'Falta confirmar el resultado con registros posteriores.'
}
const periods={core:'Histórico',extension:'Octubre',forward:'Nov. y dic.'}
const rivals=['hybrid','rotation','corrected']
const names={hybrid:'Combinación',rotation:'Adaptativo',corrected:'Corregido'}
const net=x=>x.sim?.averageBP??x.meanBP
const bp=x=>Number.isFinite(x)?num(x,2)+' pb':'—'
const tradeCount=x=>x.sim?.n??x.trades
const positive=x=>x.sim?.win??x.wins
const nUp=x=>x.callsUp
const keyFor=p=>Object.hasOwn(periods,p)?p:'core'
function tile(label,o){
  return '<div><span>'+label+'</span><strong>'+score(o)+'</strong><small>'+sizes(o)+'</small></div>'
}
function cell(x){
  return score(x)+'<small>'+num(x.hits)+' / '+num(x.n)+'</small>'
}
export function matchedTable(g){
  const up=x=>({n:x.n,hits:x.up})
  return table(['Modelo','Todas','Con filtro'],rivals.map(k=>[names[k],cell(g.all[k]),cell(g.selected[k])]).concat([
    ['Siempre al alza',cell(up(g.all)),cell(up(g.selected))],
    ['Siempre a la baja',cell({hits:g.all.n-g.all.up,n:g.all.n}),cell({hits:g.selected.n-g.selected.up,n:g.selected.n})]
  ]))
}
function costDetails(g){
  const sel=g.selected,cost=g.cost,model=cost.rotation
  return details('Costes y operaciones en positivo',
    table(['Filtro original','En positivo','Media neta'],rivals.map(k=>[names[k],positive(sel[k])+' / '+tradeCount(sel[k]),bp(net(sel[k]))]))+
    text('El cálculo incluye '+sel.flat+' cierres sin variación. Se entra al minuto siguiente y se descuenta el diferencial más un punto básico extra. Un punto básico (pb) equivale al 0,01 %.')+
    text('Acertar la dirección no asegura un saldo positivo. El precio puede cambiar antes de entrar y el movimiento puede ser menor que los costes.'))+
    details('Probar el filtro de costes por separado',
    text('Este filtro cambia las horas seleccionadas. Exige una estimación alta de cubrir los costes y una señal de dirección más fuerte que la mediana reciente.')+
    (model.n?text('Cobertura de '+percent(g.coverage)+' de las horas con movimiento en '+cost.weeks+' semanas. Ambos modelos usan las mismas horas dentro de esta tabla.')+
      table(['Filtro móvil','Aciertos','Media neta'],[['Combinación',cell(cost.hybrid),bp(cost.hybrid.meanBP)],['Corregido',cell(model),bp(model.meanBP)]])+
      text('El corregido terminó en positivo en '+model.wins+' de '+model.trades+' operaciones. Con un punto básico más de coste, su saldo medio sería '+bp(model.stressBP)+'.'):
      text('No hubo señales con dirección para este filtro en el periodo.'))+
    text(g.passes?'El resultado histórico requiere confirmación en datos nuevos.':'No se cumplen todos los criterios de validación. La prueba no envía órdenes.'))
}
export function periodSummary(key){
  const k=keyFor(key),g=study[k],sel=g.selected,a=sel.hybrid,b=sel.corrected
  const same=nUp(a)===a.n||nUp(a)===0
  const extra=k==='forward'?details('Noviembre y diciembre por separado',
    table(['Mes','Combinación','Corregido'],g.byMonth.map(o=>[o.month==='2026-11'?'Noviembre':'1–4 dic.',cell(o.base),cell(o.corrected)]))+
    text('Diciembre solo incluye cuatro días. Se verificaron '+num(study.archive.control.matched)+' de '+num(study.archive.control.checked)+' cierres de minuto en ambos lados del mercado frente al histórico de septiembre. Se conservaron '+num(study.archive.minutes)+' minutos nuevos de cotizaciones.')+
    text('Faltan datos comparables entre el 20 y el 31 de octubre y después del 4 de diciembre. Esas fechas quedan fuera.')):''
  return text(date(g.first)+' – '+date(g.last)+' · Oro al contado, una hora. Cada columna compara las mismas horas.')+
    '<div class="pair-metrics">'+tile('Combinación · todas',g.all.hybrid)+tile('Con el filtro original',a)+'</div>'+
    '<div class="pair-verdict"><b>'+(same?'El filtro solo pronosticó '+(nUp(a)?'subidas':'bajadas'):'La meta de superar el 76 % sigue pendiente')+'</b>'+
    text('El filtro original cubrió el '+percent(sel.n/g.all.n)+' de las horas con movimiento. '+(same?'La combinación hizo el mismo pronóstico en las '+sel.n+' señales. ':'')+blockReason(sel))+'</div>'+
    matchedTable(g)+text('La combinación conserva el modelo original en las señales filtradas. El adaptativo cambia el peso de seis estimaciones. El corregido ajusta el sesgo con errores anteriores.')+
    details('Ensayo mixto · mantener las señales originales',
      text('Este ensayo usa la combinación en las señales del filtro original y el modelo corregido en el resto. Se diseñó después de ver los resultados, así que requiere otra prueba con datos nuevos.')+
      table(['Todas las horas','Aciertos','Media neta'],[['Combinación',cell(g.all.hybrid),bp(net(g.all.hybrid))],
        ['Corregido',cell(g.all.corrected),bp(net(g.all.corrected))],['Mixto',cell(g.all.mixed),bp(net(g.all.mixed))]])+
      text('Con el filtro original, el mixto conserva los '+sizes(a)+' aciertos. Al evaluar todas las horas, descontar otro punto básico por operación deja una media de '+bp(g.all.mixed.stressBP)+'.')+
      (k==='forward'?text('El mixto acertó tantas veces como pronosticar siempre una bajada en este tramo. El resultado aún no demuestra una ventaja.'):''))+
    extra+costDetails(g)+
    details('Sesgo y fiabilidad',
      table(['Con filtro','Pronosticó alza','Pronosticó baja'],rivals.map(m=>[names[m],num(nUp(sel[m])),num(sel.n-nUp(sel[m]))]))+
      text('Hubo '+num(sel.up)+' subidas reales y '+num(sel.n-sel.up)+' bajadas. El modelo corregido detectó '+num(b.upHits)+' subidas y '+num(b.downHits)+' bajadas.')+
      (g.allLift?text('En todas las horas, el intervalo del 95 % para el cambio de acierto del corregido frente a la combinación va de '+num(100*g.allLift[0],2)+' a '+num(100*g.allLift[1],2)+' puntos porcentuales.'):'')+
      text(g.lift?'La diferencia de acierto del corregido frente a la combinación, con filtro, tiene un intervalo del 95 % de '+num(100*g.lift[0],2)+' a '+num(100*g.lift[1],2)+' puntos porcentuales. Se remuestrearon semanas completas.':
        'El filtro solo cubrió '+g.weeks+' semanas. Se requieren ocho para estimar aquí el intervalo por semanas.')+
      text(k==='core'?'El histórico ya se conocía al diseñar los modelos. El periodo de noviembre y diciembre se evalúa aparte.':k==='extension'?'Ya se conocía este tramo de octubre al diseñar los modelos.':'Los parámetros y los ajustes de sesgo usan resultados anteriores al 1 de octubre. Esta es una simulación histórica.'))+
    details('Ver los modelos anteriores',table(['Modelo','Todas','Con filtro'],keys.map((m,i)=>[labels[i],cell(g.all[m]),cell(sel[m])])))
}
export function pairedPanel(initial='core'){
  const key=keyFor(initial)
  const url='https://github.com/eddyflores100-lang/smc-agent/actions/runs/'+study.run
  return '<div id="pairedStudy"><div class="ft-head"><h3>Oro al contado · 1 hora</h3><a href="'+url+'" target="_blank" rel="noopener noreferrer">Ver prueba ↗</a></div>'+
    '<div class="periods" role="group" aria-label="Periodo de la prueba">'+Object.entries(periods).map(([k,label])=>
      '<button type="button" data-period="'+k+'" aria-pressed="'+(key===k)+'">'+label+'</button>').join('')+'</div>'+
    '<div id="pairPeriod" aria-live="polite">'+periodSummary(key)+'</div>'+
    '<a class="pair-demo" href="/mesa/simulador.html?s=XAUUSD&estudio=SPOT1H&guia=practica">Practicar una de las 690 señales históricas con Alicia →</a>'+
    details('¿Por qué aparecían 53 % y 48 %?',text('El 53,91 % mide las 690 señales filtradas del oro al contado de enero de 2024 a septiembre de 2026. El 48,99 % corresponde a la media anterior de futuros GC=F del 18 de diciembre de 2026, con 850 aciertos en 1.735 casos. Cambian el instrumento, las fechas y el filtro.')+
      text('En el panel inferior puedes ver la evaluación de futuros y los resultados en vivo por separado.'))+
    details('Revisar las 690 señales históricas una por una','<div class="pair-ledger"><label>Hora de Quito<select id="pairChoice" aria-label="Fecha y hora de la señal"></select></label>'+
      '<div class="pair-move"><button type="button" id="pairPrev">← Anterior</button><button type="button" id="pairNext">Siguiente →</button></div>'+
      '<div id="pairValues" aria-live="polite"></div></div>')+
    '<a class="pair-demo" href="https://github.com/eddyflores100-lang/smc-agent/blob/main/mesa/comparacion-horaria.csv" target="_blank" rel="noopener noreferrer">Ver comparaciones en CSV ↗</a></div>'
}
export function rowReport(row){
  const up=row[4]===1
  return text('Resultado real · el oro '+(up?'subió':'bajó')+' en la hora posterior.')+
    table(['Modelo','P. de alza','Resultado'],row.slice(1,4).map((v,i)=>[labels[i],percent(v/1e6),(v>500000)===up?'Acertó':'Falló']))+
    text('La combinación siguió al modelo original. '+(row[6]?'Había un anuncio oficial en las cuatro horas previas. ':'')+(row[5]?'':'El diferencial relativo era elevado.'))
}
export function wireLedger(root){
  const buttons=root.querySelectorAll?.('[data-period]')||[]
  for(const button of buttons)button.onclick=()=>{
    const period=keyFor(button.dataset.period)
    for(const option of buttons)option.setAttribute('aria-pressed',String(option===button))
    root.querySelector('#pairPeriod').innerHTML=periodSummary(period)
    const url=new URL(location.href)
    url.searchParams.set('periodo',period)
    url.searchParams.set('estudio','SPOT1H')
    history.replaceState(history.state,'',url)
  }
  const pick=root.querySelector?.('#pairChoice')
  if(!pick?.options)return
  const prev=root.querySelector('#pairPrev'),next=root.querySelector('#pairNext')
  const target=root.querySelector('#pairValues')
  const init=()=>{
    if(pick.options.length)return
    const options=document.createDocumentFragment()
    examples.forEach((row,i)=>options.append(new Option((i+1)+' · '+localTime(row[0]),String(i))))
    pick.append(options)
    const update=i=>{
      const k=Math.max(0,Math.min(examples.length-1,i))
      pick.selectedIndex=k
      prev.disabled=k===0;next.disabled=k===examples.length-1
      target.innerHTML=rowReport(examples[k])
    }
    prev.onclick=()=>update(pick.selectedIndex-1)
    next.onclick=()=>update(pick.selectedIndex+1)
    pick.onchange=()=>update(pick.selectedIndex)
    update(0)
  }
  pick.closest('details').addEventListener('toggle',init,{once:true})
}
