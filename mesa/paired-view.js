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
export function matchedTable(g){
  return table(['Modelo','Todas','Con filtro'],keys.map((k,i)=>[labels[i],score(g.all[k]),score(g.selected[k])]).concat([
    ['Siempre al alza',percent(g.all.up/g.all.n),g.selected.n?percent(g.selected.up/g.selected.n):'—']
  ]))
}
function other(g){
  if(!g)return ''
  return text(date(g.first)+' – '+date(g.last)+' · '+num(g.all.n)+' horas con dirección y '+g.selected.n+' señales del filtro original.')+
    matchedTable(g)+text('La combinación acertó '+sizes(g.all.hybrid)+' cambios. '+blockReason(g.all))
}
function tile(label,o){
  return '<div><span>'+label+'</span><strong>'+score(o)+'</strong><small>'+sizes(o)+'</small></div>'
}
export function pairedPanel(){
  const g=study.core,all=g.all,sel=g.selected
  const diff=all.hybrid.hits-all.prior.hits
  const url='https://github.com/eddyflores100-lang/smc-agent/actions/runs/'+study.run
  return '<div id="pairedStudy"><div class="ft-head"><h3>Oro al contado · 1 hora</h3><a href="'+url+'" target="_blank" rel="noopener noreferrer">Ver prueba ↗</a></div>'+
    text(date(g.first)+' – '+date(g.last)+' · Cada modelo se mide en las mismas horas.')+
    '<div class="pair-metrics">'+tile('Todas las horas',all.hybrid)+tile('Señales del filtro original',sel.hybrid)+'</div>'+
    text('El filtro seleccionó el '+percent(sel.n/all.n)+' de los cambios. En esas horas se conserva la predicción original. Las demás se evalúan con el ajuste mensual.')+
    matchedTable(g)+
    '<div class="nn-note"><b>Solo simulación · sin órdenes</b>'+
    text('La combinación sumó '+diff+' aciertos frente al original en todas las horas. La regla de predecir siempre una subida acertó '+(all.up-all.hybrid.hits)+' veces más. '+blockReason(sel))+'</div>'+
    '<a class="pair-demo" href="/mesa/simulador.html?s=XAUUSD&estudio=SPOT1H&guia=practica">Practicar una de las 690 señales con Alicia →</a>'+
    details('¿Por qué aparecían 53 % y 48 %?',text('El 53,91 % mide las señales filtradas del oro al contado. El 48,99 % corresponde a la media anterior de futuros GC=F del 18 de diciembre de 2026, con 850 aciertos en 1.735 casos. Cambian el instrumento, las fechas y el filtro.')+
      text('En las mismas 690 señales, la primera fusión de redes acertó una vez menos que la original. El ajuste mensual acertó '+sel.adaptive.hits+' y la combinación conserva los '+sel.prior.hits+' aciertos originales.')+
      text('En el panel inferior puedes ver la evaluación de futuros y los resultados de producción por separado.'))+
    details('Resultados posteriores al periodo principal',other(study.extension)+(study.forward?other(study.forward):text('Archivo verificado hasta el '+date(study.extension.last)+'. Las fechas posteriores quedan fuera por falta de datos comparables.'))+
      text('El resultado de octubre ya se conocía al diseñar la combinación. Estas son simulaciones históricas. La comprobación en vivo se muestra por separado.'))+
    details('Costes y fiabilidad',table(['Filtro original','Aciertos','Neto en pb'],keys.map((k,i)=>[labels[i],sel[k].hits+' / '+sel.n,num(sel[k].sim.averageBP,2)]))+
      text('El promedio neto incluye '+sel.hybrid.sim.n+' operaciones simuladas, con '+sel.flat+' cierres sin variación. Entrada un minuto después, diferencial y un punto básico extra. Un punto básico equivale al 0,01 %.')+
      text('En el total de horas, la diferencia estimada al 95 % frente al original va de '+num(g.hybridLift[0]*100,2)+' a '+num(g.hybridLift[1]*100,2)+' puntos porcentuales. El intervalo incluye cero. La regla se diseñó después de revisar el histórico y requiere nuevas observaciones.')+
      text('Se recalibra cada mes con predicciones y cierres anteriores, dando más peso a datos recientes. Se incluye la hora de publicaciones de empleo, inflación y tipos ya difundidas. No se usan resultados futuros.'))+
    details('Revisar las 690 señales una por una','<div class="pair-ledger"><label>Hora de Quito<select id="pairChoice" aria-label="Fecha y hora de la señal"></select></label>'+
      '<div class="pair-move"><button type="button" id="pairPrev">← Anterior</button><button type="button" id="pairNext">Siguiente →</button></div>'+
      '<div id="pairValues" aria-live="polite"></div></div>')+'</div>'
}
export function rowReport(row){
  const up=row[4]===1
  return text('Resultado real · el oro '+(up?'subió':'bajó')+' en la hora posterior.')+
    table(['Modelo','P. de alza','Resultado'],row.slice(1,4).map((v,i)=>[labels[i],percent(v/1e6),(v>500000)===up?'Acertó':'Falló']))+
    text('La combinación siguió al modelo original. '+(row[6]?'Había un anuncio oficial en las cuatro horas previas. ':'')+(row[5]?'':'El diferencial relativo era elevado.'))
}
export function wireLedger(root){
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
