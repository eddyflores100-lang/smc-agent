'use strict'
const el=id=>document.getElementById(id)
const root=document.documentElement
const set=(k,text)=>{el(k).textContent=text}
const num=(v,n=2)=>Number.isFinite(v)?v.toLocaleString('es-EC',{minimumFractionDigits:n,maximumFractionDigits:n}):'—'
const pct=v=>Number.isFinite(v)?num(v*100)+' %':'—'
const time=(t,daily=false,short=false)=>new Date(t*1000).toLocaleString('es-EC',{
  timeZone:daily?'UTC':'America/Guayaquil',day:'numeric',month:'short',
  ...(daily?{}:{hour:'2-digit',minute:'2-digit',hourCycle:'h23'}),...(!short?{year:'numeric'}:{})})
const memory=(k,fallback)=>{try{return localStorage.getItem(k)||fallback}catch{return fallback}}
const save=(k,v)=>{try{localStorage.setItem(k,v)}catch{}}
let report=null,step=0,range='all',selected=null,graph=[],busy=false,receivedAt=0,installPrompt=null
const reasonText={
  weekend:['Mercado cerrado','El oro está en pausa por el fin de semana. Puedes revisar el último precio y los resultados ya registrados.'],
  break:['Pausa diaria','Las cotizaciones están en pausa. El sistema necesita precios recientes para volver a evaluar.'],
  outside:['Fuera de horario','Se siguen recogiendo precios. La evaluación horaria utiliza una ventana fija para poder comparar los resultados.'],
  collect:['Esperar','Aún no hay una lectura de esta hora. El sistema necesita cotizaciones tomadas a tiempo.'],
  stale:['Esperar','La cotización más reciente no está verificada para esta hora. Se ha detenido la lectura.'],
  gap:['Esperar','Faltó la cotización de inicio. Esa hora quedará sin pronóstico.'],
  history:['Reuniendo datos','Faltan observaciones de los últimos cinco minutos a cuatro horas para comparar el movimiento del oro.'],
  context:['Esperar','Falta una actualización de los indicadores económicos. La lectura seguirá en pausa hasta que estén disponibles.'],
  spread:['Esperar','Hay demasiada diferencia entre los precios de compra y venta. El filtro descartó esta hora.'],
  filter:['Sin señal','El modelo hizo un cálculo, pero el filtro de errores descartó esta hora. La decisión quedó registrada.'],
  selected:['En observación','El modelo registró una dirección para esta hora. Todavía falta el cierre para saber si acertó.']
}
const cardNames={selected:'Con señal',filter:'Sin señal',spread:'Diferencial alto',history:'Datos insuficientes',gap:'Sin precio inicial',context:'Faltó contexto'}
const results={hit:'Acierto',miss:'Fallo',flat:'Empate',missing:'Sin cierre',open:'Pendiente',skip:'Sin pronóstico'}
const labels={USD:'Índice dólar',WTI:'Petróleo WTI',TNX:'Bono a 10 años',VIX:'Volatilidad VIX',GPR:'Riesgo geopolítico',DFII10:'Tasa real a 10 años',T10Y2Y:'Curva 10 y 2 años'}
function setMode(value,remember=false){
  const pro=value==='pro'
  root.dataset.mode=pro?'pro':'dummy'
  el('dummy').setAttribute('aria-pressed',String(!pro))
  el('pro').setAttribute('aria-pressed',String(pro))
  el('technicalMore').open=pro
  if(remember){
    save('oro.mode',root.dataset.mode)
    const link=new URL(location.href)
    link.searchParams.set('modo',root.dataset.mode)
    history.replaceState(null,'',link)
  }
}
function theme(value){
  const dark=value==='dark'
  root.dataset.theme=dark?'dark':'light'
  document.querySelector('meta[name=theme-color]').content=dark?'#0b1417':'#f4f5f0'
  el('theme').setAttribute('aria-label',dark?'Tema claro':'Tema oscuro')
  el('theme').querySelector('use').setAttribute('href',dark?'#i-theme':'#i-moon')
  draw()
}
function node(name,s){
  const item=document.createElement(name)
  if(s!=null)item.textContent=s
  return item
}
function row(parent,l,s,r,t){
  const line=node('div')
  line.className='item'
  for(const [title,caption] of [[l,s],[r,t]]){
    const div=node('div')
    div.append(node('strong',title),node('span',caption))
    line.append(div)
  }
  el(parent).append(line)
}
function cell(parent,k,value,small){
  const d=node('div')
  d.append(node('span',k),node('strong',value))
  if(small)d.append(node('small',small))
  el(parent).append(d)
}
const localNY=new Intl.DateTimeFormat('en-US',{weekday:'short',hour:'2-digit',hourCycle:'h23',timeZone:'America/New_York'})
function nextHour(now){
  for(let t=now-now%3600+3600;t<now+5*86400;t+=3600){
    const a=Object.fromEntries(localNY.formatToParts(new Date(t*1000)).map(v=>[v.type,v.value]))
    if(a.weekday!=='Sat'&&a.weekday!=='Sun'&&+a.hour<16)return time(t,false,true)
  }
  return 'pendiente'
}
function directionModel(report){
  const current=report.stats?.recent?.[0], estimate=report.latest
  if(report.status!=='open'||report.fresh!==true||report.reason!=='selected'||!current||
    current.slot!==Math.floor(report.now/3600)*3600||current.outcome!=='open'||!current.selected||
    ![1,-1].includes(current.side)||estimate?.slot!==current.slot)return null
  const values=estimate.votes
  if(!Array.isArray(values)||values.length!==4||values.some(x=>!Number.isFinite(x)||x<0||x>1))return null
  const up=values.reduce((a,b)=>a+b,0)/values.length
  if((up>=.5?1:-1)!==current.side)return null
  const level=Math.abs(up-.5)+.5
  const group=report.evidence?.buckets?.base.find(b=>level>=b.low&&level<b.high)
  const historical=group?.n?' Con una confianza similar, el modelo acertó '+group.hits+' de '+group.n+' señales históricas.'+(group.n<100?' Muestra pequeña.':''):''
  return 'Estimación a 1 h · subida '+pct(up)+' · bajada '+pct(1-up)+'.'+historical
}
function presentDirection(value){
  set('directionModel',value||'')
  el('directionModel').hidden=!value
}
function showReview(r,month){
  el('reviewCards').replaceChildren()
  el('reviewStudy').replaceChildren()
  el('reviewCSV').hidden=true
  set('reviewProof','')
  set('reviewVerdict','')
  if(!r?.study?.periods?.all){set('reviewStatus','Sin revisión verificada.');return}
  const last=r.latest
  const direction=v=>v===1?'alza':v===-1?'baja':'sin dirección'
  const state={hit:'acierto',miss:'fallo',flat:'empate',missing:'sin precios verificables',pending:'pendiente de cierre'}
  set('reviewStatus',last?'Lectura del '+time(last.slot,false,true)+' en Quito. Propuesta de '+direction(last.direction)+
    '. Modelo técnico, '+direction(last.opponent)+'. '+(last.accepted?'El revisor la aceptó.':'El revisor la descartó.')+
    ' Resultado de la propuesta, '+state[last.outcome]+'.':'Esperando la primera propuesta registrada con cuatro horas completas de precios.')
  cell('reviewCards','Propuestas',String(r.logged),r.conflicts+' desacuerdos con el técnico')
  cell('reviewCards','Aceptadas',String(r.accepted),r.pending+' pendientes')
  cell('reviewCards','Aciertos tras revisión',r.n?r.hits+' de '+r.n:'—',r.n?pct(r.hits/r.n):'Sin cierres evaluables')
  cell('reviewCards','Aciertos sin filtro',r.used?r.unfilteredHits+' de '+r.used:'—',r.used?pct(r.unfilteredHits/r.used):'Sin cierres evaluables')
  set('reviewProof',(r.comparable?'En '+r.comparable+' señales aceptadas con ambas direcciones disponibles, el modelo revisado acertó '+r.commonHits+' y el técnico '+r.technical+'. ':'')+
    'Entre las aceptadas, '+r.above+' cubrieron el diferencial, '+r.flat+' empataron y '+r.missing+' quedaron sin precios válidos.')
  el('reviewCSV').href='/mesa/spot/revision.csv?mes='+month
  el('reviewCSV').hidden=false
  const a=r.study.periods.all
  row('reviewStudy','Tras revisión','Aciertos de las señales aceptadas',pct(a.hits/a.n),a.hits+' de '+a.n)
  row('reviewStudy','Modelo técnico','En las mismas horas',pct(a.technical/a.n),a.technical+' de '+a.n)
  row('reviewStudy','Dirección más frecuente','Elegida al final de la prueba',pct(a.constant/a.n),a.constant+' de '+a.n)
  const gap=a.hits-a.technical
  const comparison=gap?'Diferencia frente al técnico, '+(gap>0?'+':'')+gap+' aciertos. ':'Los dos modelos empataron. '
  set('reviewVerdict','El revisor aceptó '+a.selected+' de '+a.hours+' propuestas. '+(a.selected-a.n)+' sin dirección evaluable. '+comparison+a.above+' movimientos cubrieron el diferencial. El modelo sigue en evaluación.')
}
function render(){
  const {stats,reason,status,bbo,now,daily,study,source,macro,latest,fresh}=report
  const end=stats.recent[0]
  const active=status==='open'&&fresh===true&&reason==='selected'&&end?.selected&&end.outcome==='open'&&end.slot===Math.floor(now/3600)*3600&&[1,-1].includes(end.side)
  const direction=active?directionModel(report):null
  const [,why]=reasonText[reason]||reasonText.collect
  const last=daily.at(-1)
  set('priceTitle',bbo?(fresh?'Precio medio':'Último precio medio'):'Último cierre diario')
  set('price',num(bbo?.mid??last?.price))
  if(bbo||last)el('price').append(node('small','USD'))
  const state={weekend:'Mercado cerrado',outside:'Fuera de horario',break:'Pausa diaria',stale:'Fuente pendiente',context:'Falta contexto',open:'Datos recientes'}
  set('badge',state[status]||'Verificando')
  el('badge').classList.toggle('active',status==='open')
  set('asof',time(now,false,true)+' · Quito')
  set('source',bbo?source+' · '+time(bbo.stamp,false,true)+' Quito':last?'Gold API · '+time(last.day,true):'Sin precio confirmado')
  set('spread',bbo?'Diferencial de '+num(bbo.ask-bbo.bid,3)+' USD':'')
  set('signal',active?(end.side>0?'Sesgo comprador':'Sesgo vendedor'):'Esperar')
  set('why',active?(end.side>0?'La lectura validó un sesgo al alza para esta hora.':'La lectura validó un sesgo a la baja para esta hora.')+
    ' Es una orientación del modelo, no una orden.':reason==='selected'?'No hay una señal vigente con datos confirmados.':why)
  presentDirection(direction)
  set('next',active?'Cierre previsto el '+time(end.slot+3600,false,true)+' en Quito':'Próxima evaluación el '+nextHour(now)+' en Quito')
  set('goal',stats.directionalGoal?'Meta direccional alcanzada':'Meta > 76 %')
  set('accuracy',stats.n>0&&stats.n<100?stats.hits+' / '+stats.n:pct(stats.accuracy))
  set('record',stats.n?(stats.n<100?'Aciertos · muestra inicial':stats.hits+' de '+stats.n+' aciertos'):'Sin cierres evaluables')
  set('closed',String(stats.n))
  set('waiting',stats.open===1?'1 señal pendiente':stats.open+' señales pendientes')
  set('coverage',pct(stats.coverage))
  set('volume',stats.selected+' de '+stats.total+' horas')
  set('weeks',String(stats.weeks))
  set('proof',stats.total?'Se registraron '+stats.total+' horas, con '+stats.gaps+' descartadas por falta de datos o por el diferencial. De las señales emitidas, '+stats.flat+' terminaron en empate y '+stats.missing+' quedaron sin cierre verificable.':
    'El registro de oro al contado comienza con la primera evaluación programada. La meta requiere al menos 100 señales resueltas. Los resultados históricos van aparte.')
  if(stats.n>0&&stats.n<100)el('proof').prepend('Faltan '+(100-stats.n)+' cierres para el mínimo de 100. ' )
  displayLive(stats)
  renderDuel()
  const history=report?.comparisons?.combined?.strategies?.base
  const reference=history&&Number.isInteger(history.n)&&history.n>0&&Number.isInteger(history.hits)&&history.hits>=0&&history.hits<=history.n
  if(reference)set('referenceScore','En los tres períodos históricos, el modelo principal obtuvo '+pct(history.hits/history.n)+' de aciertos ('+history.hits+' de '+history.n+' señales).')
  el('referenceScore').hidden=!reference
  for(const key of ['study','votes','moves','macro'])el(key).replaceChildren()
  const month=new Date((now-5*3600)*1000).toISOString().slice(0,7)
  const field=el('archiveMonth')
  showReview(report.review,month)
  field.max=month
  if(!field.value)field.value=month
  if(!viewingMonth)paintRows(stats.recent)
  calendar()
  quality()
  for(const [key,name] of [['archive','Ene. 2024 a sep. 2026'],['october','Oct. 2026 · 15 días'],['extra','2 nov. a 4 dic. 2026']]){
    if(key==='october'){
      const o=report?.comparisons?.october
      if(o?.n){
        const a=o.strategies.base
        row('study',name,'Filtro aplicado a '+a.n+' de '+o.n+' horas',pct(a.hits/a.n),a.hits+' aciertos de '+a.n)
      }
      continue
    }
    const {total,accepted:a}=study[key]
    row('study',name,'Filtro aplicado a '+a.n+' de '+total.n+' horas',pct(a.hits/a.n),a.hits+' aciertos de '+a.n)
    const ref=Math.max(a.up,a.n-a.up)
    el('study').append(node('p','Sin filtro, el modelo acertó '+total.hits+' de '+total.n+' horas. En las horas filtradas, elegir siempre la dirección más frecuente habría dado '+ref+' de '+a.n+' aciertos.'))
  }
  set('cut',latest?'Lectura del '+time(latest.slot,false,true)+' Quito':'Sin cálculo horario')
  if(latest?.votes){
    latest.votes.forEach((v,i)=>cell('votes',['Regresión','Sesión','Red neuronal','Árboles'][i],v>=.5?'Subida':'Bajada'))
    latest.moves.forEach((v,i)=>cell('moves',['5 min','15 min','1 h','4 h','24 h'][i],Number.isFinite(v)?pct(v/1e4):'Sin dato'))
  }else el('votes').append(node('p','Todavía no hay una hora con suficientes precios y contexto para calcular los cuatro votos.'))
  set('publication',macro?'Actualizado el '+time(macro.created,false,true)+' Quito':'En espera de actualización')
  for(const [k,item] of Object.entries(macro?.sources||{})){
    if(k==='T10Y2Y')continue
    cell('macro',labels[k],num(item.value)+(k==='TNX'||k==='DFII10'?' %':''),time(Date.parse(item.day)/1000,true,true))
  }
  if(!macro)el('macro').append(node('p','El panel solo utiliza indicadores económicos publicados y verificados.'))
  el('notice').hidden=true
  chart()
  if(el('tutor').open)lesson()
}

function chart(){
  const daily=report.daily.map(x=>[x.day,x.price])
  const ticks=report.ticks.map(x=>[x.stamp,(x.ask+x.bid)/2])
  const intraday=ticks.filter(x=>x[0]>=report.now-24*3600)
  const button=document.querySelector('[data-range=ticks]')
  button.hidden=intraday.length<2
  if(range==='ticks'&&button.hidden)range='all'
  if(daily.length<2&&!button.hidden)range='ticks'
  for(const b of document.querySelectorAll('[data-range]'))b.setAttribute('aria-pressed',b.dataset.range===range)
  graph=range==='ticks'?intraday:range==='week'?daily.slice(-5):daily
  selected=null
  el('blank').hidden=graph.length>=2
  el('tooltip').hidden=true
  set('blank','Aún faltan cierres para trazar el gráfico.')
  const isDay=range!=='ticks'
  set('chartSource',isDay?'Gold API · '+graph.length+' cierres diarios':'Swissquote · muestras de 5 min')
  const change=graph.length>1?graph.at(-1)[1]/graph[0][1]-1:null
  el('change').className=change>0?'positive':change<0?'negative':''
  set('change',change===null?'':(change>0?'+':'')+pct(change)+' en el período')
  el('observations').replaceChildren()
  for(const [t,v] of graph.slice().reverse())row('observations',time(t,isDay),isDay?'Cierre diario':'Hora de Quito',num(v)+' USD','')
  draw()
}
function draw(){
  const canvas=el('plot'),ctx=canvas.getContext('2d')
  const scale=Math.min(devicePixelRatio||1,3)
  const w=canvas.clientWidth,h=canvas.clientHeight
  if(!w||!h||graph.length<2)return
  canvas.width=Math.round(w*scale)
  canvas.height=Math.round(h*scale)
  ctx.scale(scale,scale)
  const style=getComputedStyle(root),color=k=>style.getPropertyValue('--'+k).trim()
  const money=graph.map(x=>x[1]),min=Math.min(...money),max=Math.max(...money)
  const pad=Math.max((max-min)*.14,.1),bottom=h-24,right=w-(w<340?50:62),top=10,left=4
  const y=v=>top+(bottom-top)*(max+pad-v)/(max-min+2*pad)
  const x=i=>left+(right-left)*i/(graph.length-1)
  ctx.font='11px system-ui'
  ctx.fillStyle=color('muted')
  ctx.textAlign='right'
  ctx.textBaseline='middle'
  ctx.lineWidth=1
  for(let n=0;n<=4;n++){
    const v=min-pad+(max-min+2*pad)*n/4
    ctx.strokeStyle=color('line')
    ctx.beginPath();ctx.moveTo(left,y(v));ctx.lineTo(right,y(v));ctx.stroke()
    ctx.fillText(num(v,max-min<3?2:0),w-1,y(v))
  }
  const labels=Math.min(graph.length,w<440?3:5)
  for(let j=0;j<labels;j++){
    const i=Math.round((graph.length-1)*j/(labels-1))
    ctx.textAlign=j===0?'left':j===labels-1?'right':'center'
    const label=range==='ticks'?new Date(graph[i][0]*1000).toLocaleTimeString('es-EC',{hour:'2-digit',minute:'2-digit',hourCycle:'h23',timeZone:'America/Guayaquil'}):time(graph[i][0],true,true)
    ctx.fillText(label,x(i),h-6)
  }
  const wash=ctx.createLinearGradient(0,0,0,bottom)
  wash.addColorStop(0,color('shade'));wash.addColorStop(1,'transparent')
  let start=0
  for(let j=1;j<=graph.length;j++){
    if(j<graph.length&&(range!=='ticks'||graph[j][0]-graph[j-1][0]<440))continue
    ctx.beginPath()
    for(let i=start;i<j;i++)i===start?ctx.moveTo(x(i),y(money[i])):ctx.lineTo(x(i),y(money[i]))
    ctx.strokeStyle=color('chart');ctx.lineWidth=2.4;ctx.lineJoin='round';ctx.stroke()
    ctx.lineTo(x(j-1),bottom);ctx.lineTo(x(start),bottom);ctx.closePath();ctx.fillStyle=wash;ctx.fill()
    start=j
  }
  const pos=selected??graph.length-1,px=x(pos),py=y(money[pos])
  if(selected!==null){
    ctx.setLineDash([3,4]);ctx.beginPath();ctx.moveTo(px,top);ctx.lineTo(px,bottom)
    ctx.lineWidth=1;ctx.strokeStyle=color('muted');ctx.stroke();ctx.setLineDash([])
    const info=el('tooltip')
    info.textContent=time(graph[pos][0],range!=='ticks',true)+' · '+num(money[pos])+' USD'
    info.hidden=false
    info.style.left=Math.max(0,Math.min(w-info.offsetWidth,px-info.offsetWidth/2))+'px'
  }
  ctx.fillStyle=color('chart')
  for(const size of [9,4]){
    ctx.globalAlpha=size===9?.22:1
    ctx.beginPath();ctx.arc(px,py,size,0,2*Math.PI);ctx.fill()
  }
}
function lesson(){
  const s=report?.stats,bbo=report?.bbo,last=report?.daily.at(-1)
  const price=bbo?'Swissquote publicó un precio medio de '+num(bbo.mid)+' dólares el '+time(bbo.stamp)+' en Quito.':
    last?'El último cierre diario de Gold API fue de '+num(last.price)+' dólares el '+time(last.day,true)+'.':'Todavía no se ha verificado un precio.'
  const lessons=[
    ['Reconoce el precio',price+' XAU representa una onza troy de oro. USD indica que el precio está en dólares.'],
    ['Lee la señal',el('signal').textContent+'. '+el('why').textContent+' '+(el('directionModel').hidden?'No hay porcentaje vigente para mostrar.':el('directionModel').textContent)],
    ['Comprueba el cierre','Al terminar la hora, compara el precio final con el inicial en el registro. Si la dirección coincide, el sistema cuenta un acierto. Un empate queda aparte.'],
    ['Mira cuántas veces acertó',(s?.n?'En vivo se han acertado '+s.hits+' de '+s.n+' señales, un '+pct(s.accuracy)+'.':'Todavía no hay señales cerradas con resultado verificable.')+' El acierto histórico no indica cuánto puedes ganar.']
  ]
  set('stage','Paso '+(step+1)+' de '+lessons.length)
  set('stepTitle',lessons[step][0]);set('lesson',lessons[step][1])
  el('prev').disabled=step===0
  set('advance',step===3?'Ver registro':'Siguiente')
  document.querySelectorAll('#steps i').forEach((v,i)=>v.classList.toggle('done',i<=step))
  el('reply').hidden=true
}
function question(k){
  const s=report?.stats,bbo=report?.bbo
  const reply={
    market:report?el('why').textContent+' '+el('next').textContent+'.':'Faltan datos verificados. Es mejor esperar a que la consulta termine.',
    score:(s?.directionalGoal?'Sí, en el registro de dirección. ':'Aún no está validado. ')+(s?.n?'El registro suma '+s.hits+' aciertos de '+s.n+' señales. ':'Aún no hay resultados cerrados. ')+'La meta exige más del 76 %. Con 100 resultados harían falta 77 aciertos y al menos ocho semanas de seguimiento.',
    compare:'Un porcentaje puede subir al dar menos señales. Abre «Comparar modelos y competidores» y mira primero las horas en las que ambos respondieron. El acierto en esas horas permite una comparación directa.',
    events:report?.evidence?'Durante la hora del anuncio de empleo de EE. UU., el oro se movió una mediana del '+num(report.evidence.events.empsit.median,3)+' %. En otras jornadas a esa misma hora fue del '+num(report.evidence.events.empsit.typical,3)+' %. El aviso sirve para reconocer una hora de mayor movimiento. El precio puede subir o bajar.':'La agenda está pendiente de verificación.',
    cost:'Es la distancia entre el precio al que se compra y el precio al que se vende.'+(bbo?' En la última cotización, la compra estaba en '+num(bbo.ask,3)+' y la venta en '+num(bbo.bid,3)+' USD.':'')+' Por eso acertar la dirección no garantiza una ganancia.'
  }
  set('reply',reply[k]);el('reply').hidden=false
}
async function refresh(){
  if(busy)return
  busy=true;el('reload').setAttribute('aria-busy','true')
  try{
    const response=await fetch('/mesa/spot/datos',{cache:'no-store',signal:AbortSignal.timeout(12000)})
    if(!response.ok)throw Error()
    const data=await response.json()
    if(!data.stats||!Array.isArray(data.daily)||!Number.isFinite(data.now)||!data.study?.archive)throw Error()
    report=data
    receivedAt=Date.now()
    render()
  }catch{
    set('notice','No se pudo actualizar el registro. '+(report?'Se conservan los últimos datos verificados. ':'')+'Pulsa el botón de actualizar para reintentar.')
    el('notice').hidden=false
    set('signal','Esperar');set('badge','Actualización no disponible');set('why','La lectura quedó en pausa porque no hay datos recientes. Pulsa actualizar para volver a comprobarla.');presentDirection(null)
    set('reviewStatus','Actualización pendiente. Se muestran las últimas cifras guardadas.');set('next','Actualización pendiente');el('badge').classList.remove('active')
    el('macroAlert').hidden=true
    set('nextEvent','Actualización pendiente')
    if(!report){set('blank','Sin precios verificados');set('source','Fuente pendiente');set('asof','')}
    if(el('tutor').open)lesson()
  }finally{busy=false;el('reload').setAttribute('aria-busy','false')}
}
el('plot').addEventListener('pointermove',event=>{
  if(graph.length<2)return
  const box=el('plot').getBoundingClientRect()
  selected=Math.max(0,Math.min(graph.length-1,Math.round((event.clientX-box.left-4)/(box.width-(box.width<340?54:66))*(graph.length-1))))
  draw()
})
function reset(){selected=null;el('tooltip').hidden=true;draw()}
el('plot').addEventListener('pointerleave',reset)
el('plot').addEventListener('blur',reset)
el('plot').addEventListener('keydown',e=>{
  if(e.key==='Escape')return reset()
  if(!['ArrowRight','ArrowLeft'].includes(e.key)||graph.length<2)return
  e.preventDefault()
  selected=Math.max(0,Math.min(graph.length-1,(selected??graph.length-1)+(e.key==='ArrowLeft'?-1:1)))
  draw()
})
new ResizeObserver(draw).observe(el('plot'))
for(const b of document.querySelectorAll('[data-range]'))b.onclick=()=>{range=b.dataset.range;if(report)chart()}
for(const b of document.querySelectorAll('[data-answer]'))b.onclick=()=>question(b.dataset.answer)
el('guide').onclick=()=>{step=0;lesson();el('tutor').showModal();if(Date.now()-receivedAt>60000)void refresh()}
el('guideReload').onclick=refresh
el('exit').onclick=()=>el('tutor').close()
el('prev').onclick=()=>{step=Math.max(0,step-1);lesson()}
el('advance').onclick=()=>{
  if(step<3){step++;lesson();return}
  el('tutor').close()
  el('ledger').open=true;el('ledger').querySelector('summary').focus()
  el('ledger').scrollIntoView({block:'center'})
}
el('reload').onclick=refresh
el('dummy').onclick=()=>setMode('dummy',true)
el('pro').onclick=()=>setMode('pro',true)
setMode(new URL(location.href).searchParams.get('modo')||memory('oro.mode','dummy'))
el('theme').onclick=()=>{theme(root.dataset.theme==='dark'?'light':'dark');save('smc.style',root.dataset.theme)}
theme(memory('smc.style','dark'))
if('serviceWorker' in navigator)navigator.serviceWorker.register('/mesa/sw.js',{scope:'/'}).catch(()=>{})
window.addEventListener('beforeinstallprompt',e=>{
  e.preventDefault();installPrompt=e;el('install').hidden=false
})
el('install').onclick=async()=>{
  if(!installPrompt)return
  const ev=installPrompt;installPrompt=null;el('install').hidden=true
  await ev.prompt()
}
window.addEventListener('appinstalled',()=>{el('install').hidden=true})
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh()})

let comparisonPeriod='live'
function displayLive(s){
  el('segments').replaceChildren()
  el('scoreDetails').hidden=!s.n
  if(!s.n)return
  set('spreadCount',s.above+' de '+s.n+' movimientos cubrieron el diferencial')
  const fixed=Math.max(s.up,s.n-s.up)
  set('benchmarkLive','Responder siempre en la dirección más frecuente habría acertado '+fixed+' de '+s.n+
    ' en las mismas horas. La comparación con el diferencial usa las cotizaciones de ambos extremos y excluye comisiones.')
  for(const v of [...s.bySide,...s.sessions]){
    const label=v.side?(v.side===1?'Subidas':'Bajadas'):['00 a 02 h NY','03 a 07 h NY','08 a 15 h NY'][v.session]
    cell('segments',label,v.n?pct(v.hits/v.n):'—',v.n?v.hits+' de '+v.n:'Sin cierres')
  }
}
function renderDuel(){
  const data=report?.comparisons?.[comparisonPeriod]
  const k=el('strategy').value
  const name=el('strategy').selectedOptions[0].textContent
  const desc={
    trained:'Combina regresión y árboles sobre precios de cinco y quince minutos. Solo deja pasar las lecturas que superan el filtro fijado con 2022 y 2023.',
    duo:'Exige que el modelo principal y el técnico superen sus propios filtros y coincidan en la dirección. Es una prueba exploratoria.',
    joint:'Ambos deben coincidir en la dirección y uno debe pasar su filtro. Es una prueba exploratoria.',
    consensus:'Separa medias móviles y osciladores, y exige el mismo sentido en cinco y quince minutos.',
    breakout:'Pide que el último precio rompa el máximo o mínimo previo de doce muestras en ambos intervalos.',
    trend:'Selecciona horas en las que el cambio de la última hora coincide con el de las últimas cuatro.',
    contrary:'Utiliza la dirección opuesta a la indicada por el consenso de medias y osciladores.',
    agreement:'Combina el nuevo clasificador con una confirmación técnica en dos intervalos.',
    confirm:'Solo admite una lectura del modelo principal cuando coincide con la dirección del consenso técnico.'
  }
  set('describe',desc[k])
  for(const b of document.querySelectorAll('[data-period]'))b.setAttribute('aria-pressed',String(b.dataset.period===comparisonPeriod))
  el('duel').replaceChildren()
  set('overlap','');set('strength','')
  if(!data?.n){
    set('compareCaption','Aún no hay horas cerradas comparables. Selecciona un período histórico para revisar las pruebas por separado.')
    return
  }
  const start={live:'Registro en vivo de Swissquote',combined:'Total de los tres períodos históricos, con octubre parcial',october:'Octubre de 2026, con datos de 15 días',recent:'Del 2 de noviembre al 4 de diciembre de 2026',archive:'De enero de 2024 a septiembre de 2026'}
  set('compareCaption',start[comparisonPeriod]+' · '+data.n+' horas con cuatro horas de precios previos completos. '+(comparisonPeriod==='live'?'':'Datos históricos de Dukascopy.'))
  const a=data.strategies.base,b=data.strategies[k]
  for(const [label,r] of [['Modelo principal',a],[name,b]]){
    const box=node('section')
    box.append(node('strong',label),node('output',r.n?pct(r.hits/r.n):'—'),node('span',r.n?r.hits+' aciertos de '+r.n+' señales':'Sin señales'))
    const bar=node('div')
    bar.className='line'
    const fill=node('span')
    fill.style.width=(r.n?100*r.hits/r.n:0)+'%'
    bar.append(fill);box.append(bar)
    for(const [key,val] of [['Horas con señal',pct(r.n/data.n)],['Cubrieron el diferencial',r.n?r.above+' de '+r.n:'—'],['Siempre en el sentido más frecuente',r.n?Math.max(r.up,r.n-r.up)+' de '+r.n:'—']]){
      const line=node('div')
      line.className='item'
      line.append(node('span',key),node('strong',val))
      box.append(line)
    }
    el('duel').append(box)
  }
  set('overlap',b.common?'En las '+b.common+' horas en que ambos dieron señal, el modelo principal acertó '+b.baseHits+' y el otro método acertó '+b.commonHits+'.':'No hubo cierres con señal de ambos métodos en este período.')
  const warnings=[]
  if(b.n)warnings.push('Superar el 76 % en una muestra de este tamaño requiere '+(Math.floor(76*b.n/100)+1)+' aciertos de '+b.n+'.')
  if(b.n<100)warnings.push('La muestra del método elegido tiene menos de 100 señales.')
  if(b.n/data.n<.05)warnings.push('Su cobertura es menor al 5 %.')
  if(b.n&&b.hits<=Math.max(b.up,b.n-b.up))warnings.push('El método elegido no supera la dirección mayoritaria en su muestra.')
  set('strength',[...warnings,'La marca está en 76 %. Cubrir el diferencial se comprueba con precios de compra y venta observados. Faltan comisiones y ejecución para medir ganancias.'].join(' '))
}
for(const b of document.querySelectorAll('[data-period]'))b.onclick=()=>{
  comparisonPeriod=b.dataset.period
  renderDuel()
}
el('strategy').onchange=renderDuel
if(location.hash==='#comparativa'){
  el('comparativa').open=true
  comparisonPeriod='combined'
}

el('reminder').onchange=()=>{el('ics').href='/mesa/spot/agenda.ics'+(el('reminder').checked?'?aviso=15':'')}
const releaseNames={empsit:'Empleo',cpi:'Inflación (IPC)',fomc:'Reserva Federal'}
let eventChoice='all'
function calendar(){
  const a=report?.agenda,ev=report?.evidence
  if(!a||!ev)return
  const current=a.active,next=a.upcoming[0]
  const message=current?(current.at>report.now?'Próximo anuncio · ':'Anuncio reciente · ')+current.title+' · '+time(current.at,false,true)+' Quito':''
  el('agenda').classList.toggle('near',!!current)
  el('macroAlert').hidden=!current
  set('macroAlert',message)
  set('nextEvent',message||(next?next.title+' · '+time(next.at,false,true)+' Quito':'Sin fechas posteriores verificadas'))
  for(const b of document.querySelectorAll('[data-event]'))b.setAttribute('aria-pressed',String(b.dataset.event===eventChoice))
  const list=el('calendarList')
  const events=a.upcoming.filter(x=>eventChoice==='all'||x.category===eventChoice)
  list.replaceChildren()
  for(const e of events.slice(0,3)){
    const link=node('a')
    link.href=e.url;link.target='_blank';link.rel='noopener noreferrer'
    link.append(node('strong',e.title),node('span',time(e.at)+' ↗'))
    list.append(link)
  }
  if(!events.length)list.append(node('p','No quedan fechas verificadas para este filtro.'))
  el('impacts').replaceChildren()
  for(const [k,x] of Object.entries(ev.events)){
    if(eventChoice!=='all'&&eventChoice!==k)continue
    row('impacts',releaseNames[k],x.hours+' anuncios · '+x.up+' subidas',
      num(x.median,3)+' %',num(x.typical,3)+' % en otras '+x.controlHours+' horas')
  }
  const {release,without,withoutAdjacent}=ev.blocks
  const total=ev.profiles.combined.base
  set('releaseEffect','El modelo principal emitió '+release.base.n+' señales durante los anuncios. Acertó '+release.base.hits+
    '. Al excluir esas horas, el acierto total pasaría de '+pct(total.hits/total.n)+' a '+pct(without.base.hits/without.base.n)+
    '. Al excluir también la hora anterior y la siguiente, sería del '+pct(withoutAdjacent.base.hits/withoutAdjacent.base.n)+'. La muestra es pequeña.')
}
for(const b of document.querySelectorAll('[data-event]'))b.onclick=()=>{eventChoice=b.dataset.event;calendar()}

const fixedHits=r=>Math.max(r.up,r.n-r.up)
const margin=r=>{const n=r.hits-fixedHits(r);return (n>0?'+':'')+n}
function quality(){
  const ev=report?.evidence
  if(!ev)return
  const k=el('testModel').value
  const x=ev.profiles.combined[k]
  el('scoreAudit').replaceChildren()
  el('yearAudit').replaceChildren()
  cell('scoreAudit','Acierto',pct(x.hits/x.n),x.hits+' de '+x.n+' señales')
  cell('scoreAudit','Equilibrada',pct(x.balanced),'Cobertura de '+pct(x.n/ev.hours))
  cell('scoreAudit','Aciertos de ventaja',margin(x),'Referencia de '+fixedHits(x)+' aciertos')
  row('yearAudit','Subidas previstas',x.callsUp+' señales',pct(x.hitsUp/x.callsUp),x.hitsUp+' aciertos')
  row('yearAudit','Bajadas previstas',(x.n-x.callsUp)+' señales',pct((x.hits-x.hitsUp)/(x.n-x.callsUp)),(x.hits-x.hitsUp)+' aciertos')
  for(const [year,s] of Object.entries(ev.years)){
    const r=s[k]
    row('yearAudit',year==='2026'?'2026 parcial':year,r.hits+' de '+r.n+' señales',pct(r.hits/r.n),margin(r)+' frente a la referencia')
  }
  set('calibration',x.brier!=null?
    'Confianza media del cálculo antes de conocer el cierre, '+pct(x.meanConfidence)+'. Acierto observado, '+pct(x.hits/x.n)+
    '. El error de Brier fue '+num(x.brier,5)+'. Asignar 50 % a cada dirección da 0,25. Un valor menor es mejor.':
    'Esta regla combina decisiones de dos filtros. No le asignamos una probabilidad propia.')
  el('bands').replaceChildren()
  for(const b of ev.buckets[k]||[]){
    if(!b.n)continue
    const label=b.high>1?'Desde '+pct(b.low):pct(b.low)+' a < '+pct(b.high)
    row('bands',label,'Confianza estimada',pct(b.hits/b.n),b.hits+' aciertos de '+b.n+(b.n<100?' · Muestra pequeña':''))
  }
  const notes={
    base:'Cuatro modelos estiman la dirección y un filtro separado evalúa si se publica.',
    trained:'El modelo técnico combina regresión y árboles sobre precios de cinco y quince minutos.',
    duo:'Requiere que ambos modelos den señal y coincidan. La cobertura queda por debajo del mínimo del 5 %.',
    joint:'Los modelos deben coincidir y al menos uno debe pasar su filtro.',
    symmetric:'Prueba exploratoria con cinco predictores y sin término constante. La regresión y el umbral se fijaron con datos de 2022 y 2023.',
    blend:'Solo predijo bajadas en las horas seleccionadas. Prueba exploratoria de los cuatro votos del modelo principal y el cálculo técnico, combinados mediante una regresión ajustada con datos de 2022 y 2023.'
  }
  set('methodNote',notes[k]+' En '+x.above+' de '+x.n+' señales el movimiento cubrió el diferencial. Se excluyen comisiones y ejecución.')
}
el('testModel').onchange=quality
let archiveRequest=0,viewingMonth=false
function paintRows(rows){
  const list=el('rows')
  list.replaceChildren()
  if(!rows.length)list.append(node('p',viewingMonth?'Este mes aún no tiene registros en vivo.':'Aún no se ha registrado ninguna hora. Cada pronóstico se guarda antes de conocer el cierre.'))
  for(const r of rows){
    const label=r.selected?(r.side>0?'Subida':'Bajada'):cardNames[r.reason]||'Descartada'
    const endPrice=r.endBid&&r.endAsk?num((r.endBid+r.endAsk)/2,3):null
    const announced=releaseNames[r.category]
    row('rows',label,'Registro del '+time(r.issued,false,true)+' Quito'+(announced?' · '+announced:''),
      r.selected?results[r.outcome]:'Sin señal',r.bid?'Inicio '+num((r.bid+r.ask)/2,3)+(endPrice?' · Fin '+endPrice:''):'Sin cotización')
  }
}
function recent(){
  archiveRequest++;viewingMonth=false
  el('recentRows').hidden=true
  el('csv').hidden=true
  set('ledgerMessage','Últimas horas registradas')
  if(report)paintRows(report.stats.recent)
  else el('rows').replaceChildren()
}
async function loadMonth(){
  const field=el('archiveMonth')
  const month=field.value
  if(!field.reportValidity())return
  const id=++archiveRequest
  viewingMonth=true
  el('csv').hidden=true
  el('recentRows').hidden=false
  set('ledgerMessage','Consultando el registro mensual…')
  el('rows').replaceChildren()
  try{
    const query='?mes='+encodeURIComponent(month)
    const res=await fetch('/mesa/spot/registro'+query,{cache:'no-store',signal:AbortSignal.timeout(12000)})
    if(!res.ok)throw Error()
    const data=await res.json()
    if(data.month!==month||!Array.isArray(data.rows))throw Error()
    if(id!==archiveRequest)return
    const seen=data.rows.filter(r=>r.selected&&['hit','miss'].includes(r.outcome))
    const hits=seen.filter(r=>r.outcome==='hit').length
    set('ledgerMessage',month+' · '+data.rows.length+' horas registradas · '+(seen.length?hits+' aciertos de '+seen.length+' señales cerradas':'Sin señales evaluables')+' · Consulta del '+time(data.now,false,true))
    paintRows(data.rows)
    el('csv').href='/mesa/spot/registro.csv'+query;el('csv').hidden=false
  }catch{
    if(id===archiveRequest)set('ledgerMessage','No se pudo consultar el mes. Revisa la fecha y vuelve a intentarlo.')
  }
}
el('archiveMonth').oninput=recent
el('loadArchive').onclick=loadMonth
el('recentRows').onclick=recent
for(const key of ['agenda','ledger','calidad','revision']){
  if(location.hash==='#'+key)el(key).open=true
}

refresh()
setInterval(()=>{if(!document.hidden)refresh()},60000)
