'use strict'
const $=id=>document.getElementById(id)
const set=(id,value)=>{$(id).textContent=value}
function node(tag,value){const n=document.createElement(tag);if(value!=null)n.textContent=value;return n}
const names={BTC:'Bitcoin',ETH:'Ethereum',SOL:'Solana',XRP:'XRP',BNB:'BNB',PAXG:'PAX Gold'}
const symbols=Object.keys(names)
const full=x=>x+'USD'
const fmt=(v,n=2)=>Number.isFinite(v)?v.toLocaleString('es-EC',{minimumFractionDigits:n,maximumFractionDigits:n}):'—'
const cash=v=>Number.isFinite(v)?v.toLocaleString('es-EC',{notation:'compact',maximumFractionDigits:2}):'—'
const value=v=>fmt(v,v<1?5:v<10?4:2)
const percent=v=>Number.isFinite(v)?fmt(100*v)+' %':'—'
const signed=v=>(v>0?'+':'')+percent(v)
const when=(s,day=false,seconds=false)=>new Date(1000*s).toLocaleString('es-EC',{timeZone:'America/Guayaquil',hourCycle:'h23',hour:'2-digit',minute:'2-digit',...(day?{day:'numeric',month:'short'}:{}),...(seconds?{second:'2-digit'}:{})})
let key=new URL(location.href).searchParams.get('par')?.toUpperCase()||'BTC'
if(!symbols.includes(key))key='BTC'
let report=null,period='total',epoch=0,busy=null,stamp=0
function switchTheme(mode){
  document.documentElement.dataset.skin=mode
  $('skin').setAttribute('aria-label',mode==='night'?'Activar tema claro':'Activar tema oscuro')
  document.querySelector('meta[name=theme-color]').content=mode==='night'?'#0b1417':'#f2f5f2'
  try{localStorage.setItem('smc.style',mode==='night'?'dark':'light')}catch{}
}
try{switchTheme(localStorage.getItem('smc.style')==='light'?'day':'night')}catch{}
$('skin').onclick=()=>switchTheme(document.documentElement.dataset.skin==='day'?'night':'day')
function line(id,title,note){
  const n=node('div')
  n.className='row'
  n.append(node('span',title),node('b',note))
  $(id).append(n)
}
function timeTick(s){return Math.max(0,Math.round((report.now-s)/60))}
function paintTiles(rows){
  for(const label of symbols){
    const q=rows?.find(r=>r.pair===full(label))
    const b=$('market'+label)
    b.setAttribute('aria-pressed',String(label===key))
    const title=node('span',label+' / USD')
    const delta=node('span',q?.price?when(q.stamp,false,true):q?.error?'Sin datos':'Pendiente')
    const change=report?.scan?.assets?.find(a=>a.symbol===label)?.hour
    const movement=node('span',Number.isFinite(change)?signed(change)+' · 1 h':'— · 1 h')
    movement.className=change>0?'pos':change<0?'neg':''
    b.replaceChildren(title,node('strong',value(q?.price)),movement,delta)
  }
}
let horizon='hour'
function scanBoard(){
  const s=report?.scan
  $('scanRows').replaceChildren()
  $('strategyTotals').replaceChildren()
  set('sweepClock',s?.slot?when(s.slot)+' Quito':'Sin corte')
  for(const b of document.querySelectorAll('[data-horizon]'))b.setAttribute('aria-pressed',String(b.dataset.horizon===horizon))
  const score=r=>Number.isFinite(r[horizon])?Math.abs(r[horizon]):-1
  const rows=(s?.assets||[]).slice().sort((a,b)=>score(b)-score(a))
  for(const r of rows){
    const b=node('button')
    b.className='scanRow'
    b.setAttribute('aria-pressed',String(r.symbol===key))
    b.append(node('b',r.symbol))
    for(const k of ['short','hour']){
      const x=r[k],v=node('span',Number.isFinite(x)?signed(x):'—')
      v.className=x>0?'pos':x<0?'neg':''
      if(k===horizon)v.dataset.sort=''
      b.append(v)
    }
    b.append(node('span',percent(r.flow)),node('span',fmt(r.spread)))
    b.onclick=()=>{$('market'+r.symbol).click();$('reload').focus({preventScroll:true});$('assets').scrollIntoView({block:'start'})}
    $('scanRows').append(b)
  }
  const usable=rows.filter(r=>score(r)>=0)
  const up=usable.filter(r=>r[horizon]>0).length,down=usable.filter(r=>r[horizon]<0).length
  set('breadth',usable.length?'En '+(horizon==='hour'?'una hora':'15 minutos')+', '+up+' al alza, '+down+' a la baja y '+(usable.length-up-down)+' sin cambio. '+(usable.length<6?'Faltan '+(6-usable.length)+' comparaciones. ':'')+'Capturas de Kraken cada cinco minutos.':'Sin capturas comparables para este intervalo.')
  set('targetNote',s?'Objetivo de acierto superior al 76 %. Estas cifras describen las últimas 24 horas. Las señales de distintos activos pueden coincidir en el tiempo.':'Esperando registros verificables.')
  if(!s)return
  for(const [name,x] of [['Modelo de precios',s.model],['Libro y operaciones',s.flow]]){
    const card=node('article')
    const title=x.n?x.hits+' de '+x.n+(x.n>=100?' · '+percent(x.hits/x.n):''):'Sin cierres evaluables'
    card.append(node('h3',name),node('b',title))
    card.append(node('small',x.valid+' lecturas válidas de '+x.hours+' registros · '+x.pass+' sin señal · '+x.pending+' pendientes.'))
    if(x.flat+x.missing)card.append(node('small',x.flat+' empates · '+x.missing+' sin cierre.'))
    if(x.n)card.append(node('small',x.above+' cubrieron el diferencial. '+(x.n<100?'Muestra menor de 100 señales.':'')))
    $('strategyTotals').append(card)
  }
}
for(const button of document.querySelectorAll('[data-horizon]'))button.onclick=()=>{horizon=button.dataset.horizon;scanBoard()}
function meter(id,v){
  const valid=Number.isFinite(v)&&v>=0&&v<=1
  $(id).style.width=(valid?100*v:0)+'%'
  $(id).parentNode.classList.toggle('valid',valid)
}
function svg(tag,params){
  const e=document.createElementNS('http://www.w3.org/2000/svg',tag)
  for(const [k,v] of Object.entries(params))e.setAttribute(k,v)
  $('canvas').append(e)
  return e
}
function chart(bars=[]){
  const c=$('canvas')
  c.replaceChildren();$('points').replaceChildren()
  $('noChart').hidden=bars.length>1
  for(const id of ['first','hover','final'])set(id,'')
  c.onpointermove=null;c.onkeydown=null;c.onpointerleave=null
  if(bars.length<2)return
  const prices=bars.map(r=>r[1]),min=Math.min(...prices),max=Math.max(...prices)
  const x=i=>6+628*i/(bars.length-1),y=v=>max===min?102:190-176*(v-min)/(max-min)
  const color=prices.at(-1)>=prices[0]?'var(--pos)':'var(--neg)'
  for(let i=0;i<5;i++)svg('line',{x1:0,y1:14+44*i,x2:640,y2:14+44*i,stroke:'var(--line)','stroke-dasharray':'4 5'})
  const path='M'+prices.map((v,i)=>x(i)+' '+y(v)).join(' L')
  svg('path',{d:path+' L634 202 L6 202 Z',fill:color,opacity:'.07'})
  svg('path',{d:path,stroke:color,fill:'none','stroke-width':2.5,'stroke-linejoin':'round','vector-effect':'non-scaling-stroke'})
  const dot=svg('circle',{r:5,fill:color,stroke:'var(--panel)','stroke-width':2})
  let idx=bars.length-1
  function focus(i){
    idx=Math.max(0,Math.min(bars.length-1,i))
    dot.setAttribute('cx',x(idx));dot.setAttribute('cy',y(prices[idx]))
    set('hover',when(bars[idx][0])+' · '+value(prices[idx]))
  }
  c.setAttribute('tabindex','0')
  c.setAttribute('aria-label','Cierres de '+key+' en USD. Usa las flechas o consulta la lista de precios.')
  c.onpointermove=e=>{const r=c.getBoundingClientRect();focus(Math.round((e.clientX-r.left)/r.width*(bars.length-1)))}
  c.onpointerleave=()=>focus(bars.length-1)
  c.onkeydown=e=>{if(['ArrowRight','ArrowLeft'].includes(e.key)){e.preventDefault();focus(idx+(e.key==='ArrowRight'?1:-1))}}
  focus(idx)
  set('first',when(bars[0][0],true));set('final',when(bars.at(-1)[0],true))
  for(const [t,v] of bars.slice().reverse())line('points',when(t,true),value(v)+' USD')
}
function derivative(f){
  set('futureName',f?.symbol||'')
  set('funding',f?f.venue+' · Precio de marca '+value(f.mark)+' '+f.currency+' · Referencia '+value(f.index)+' '+f.currency+' · Interés abierto '+fmt(f.openInterest,3)+' unidades del contrato.':'Sin datos recientes del contrato perpetuo de este activo.')
  const direction=f?.funding===1?'Los compradores pagan a los vendedores.':f?.funding===-1?'Los vendedores pagan a los compradores.':f?.funding===0?'Tasa de financiación nula.':'Tasa de financiación sin confirmar.'
  const rate=Number.isFinite(f?.rate)?'Financiación '+fmt(100*f.rate,6)+' %. ':''
  set('futStamp',f?rate+direction+' Respuesta de las '+when(f.stamp,true,true)+' Quito. '+(f.currency==='USDT'?'El contrato cotiza en USDT. ':'')+'Los pronósticos se evalúan con el precio al contado en USD.':'')
  const obs=report?.scan?.assets?.find(r=>r.symbol===key)
  const moves=[5,15,60].filter(n=>Number.isFinite(obs?.['interest'+n])).map(n=>n+' min '+signed(obs['interest'+n]))
  set('oiChange',moves.length?'Cambio del interés abierto en Hyperliquid hasta las '+when(report.scan.slot)+' Quito · '+moves.join(' · '):'')
  $('oiChange').hidden=!moves.length
}
function priceCard(q,d){
  set('one','CSV de '+key)
  $('one').href='/mesa/spot/muestras.csv?par='+key
  document.title=key+' / USD · Mercados 24/7 · AliceLabs'
  set('symbol',names[key]+' / USD')
  set('price',value(q?.price))
  set('venue',q?.price?'Kraken':'Sin verificar')
  set('asOf',q?.price?'Precio medio · '+when(q.stamp,true,true)+' Quito'+(d?.end?' · Variación y volumen de 24 h hasta las '+when(d.end):''):'Cotización pendiente de verificar')
  set('change',Number.isFinite(d?.change)?signed(d.change):'')
  $('change').className=d?.change>0?'pos':d?.change<0?'neg':''
  set('bid',value(q?.bid));set('ask',value(q?.ask));set('volume',d?.volume?cash(d.volume)+' USD':'—')
  chart(d?.bars)
  set('buys',percent(d?.flow));set('bids',percent(d?.book?.share))
  meter('flow',d?.flow);meter('book',d?.book?.share)
  set('cash',d?.trades?d.trades+' operaciones · '+cash(d.cash)+' USD entre '+when(d.start,false,true)+' y '+when(d.last,false,true)+' Quito.'+
    (timeTick(d.last)>5?' La última operación fue hace '+timeTick(d.last)+' min.':''):'No hay una muestra reciente de operaciones confirmada.')
  set('depth',d?.book?'Diez niveles por lado · '+cash(d.book.bids)+' USD en compra y '+cash(d.book.asks)+' USD en venta. Consulta de las '+when(d.book.stamp,false,true)+'.':'Profundidad pendiente de verificar.')
  const pre=key==='PAXG'?'PAX Gold es un activo digital distinto del oro XAU/USD. ':''
  const hint=Number.isFinite(d?.flow)?(d.flow>.5?'Los compradores iniciaron más de la mitad del importe negociado. ':d.flow<.5?'Los vendedores iniciaron más de la mitad del importe negociado. ':'Los importes negociados se repartieron por igual. ')+
    (d.book&&((d.flow>.5)!==(d.book.share>.5))?'El libro de órdenes se inclina hacia el otro lado. ':'')+'Este reparto puede cambiar en segundos.':'Sin una muestra de transacciones reciente, el libro solo indica cuánto se ofrece a cada precio.'
  set('hint',pre+hint)
}
function trialText(title,a){
  if(!a)return ''
  const [n,h,b,d]=a
  return title+' · '+h+' aciertos de '+n+' ('+percent(h/n)+'). La referencia acertó '+b+' de '+n+'. Hubo '+d+' discrepancias.'
}
function research(){
  const x=report?.experiments
  const rows=x?.temporal?.[period]
  $('neuralRows').replaceChildren()
  const label={total:'Enero a noviembre',weekend:'Fines de semana de enero a noviembre',december:'1 al 18 de diciembre'}[period]
  set('neuralSource',rows?key+'/USDT · '+label+' de 2026. Entrenamiento en 2023 y 2024. Filtros fijados en 2025.':'Pendiente de verificación.')
  if(rows)for(const [k,name] of [['conv','Convolucional'],['transformer','Transformer'],['gated','Combinación con filtro']]){
    const [n,h,b,d]=rows[k]
    const card=node('div'),left=node('span',name),right=node('span',h+' de '+n+' · '+percent(h/n))
    card.className='strategyRow'
    left.append(node('small','Referencia de precios · '+b+' de '+n))
    right.append(node('small',d+' direcciones distintas'))
    const delta=node('b',(h>b?'+':'')+(h-b))
    delta.className=h>b?'pos':h<b?'neg':''
    card.append(left,right,delta)
    $('neuralRows').append(card)
  }
  set('futureStudy',period==='total'?trialText('Añadir datos de futuros a la predicción al contado de '+key+' entre los minutos 5 y 65',x?.derivatives):'')
  $('liquidations').hidden=!x?.kraken
  set('liquidationStudy',trialText(key+'/USD · Contrato perpetuo',x?.kraken))
}
function evidence(){
  research()
  for(const b of document.querySelectorAll('[data-period]'))b.setAttribute('aria-pressed',String(b.dataset.period===period))
  const z=report?.history?.[period]
  set('score',z?.n?percent(z.hits/z.n):'—')
  set('n',z?z.hits+' / '+z.n:'—')
  set('coverage',z?.hours?percent(z.n/z.hours):'—')
  set('baseline',z?key+'/USDT en Binance · '+z.n+' señales entre '+fmt(z.hours,0)+' horas evaluables. El modelo de precios acertó '+z.priceHits+' en las mismas señales y la dirección mayoritaria acertó '+Math.max(z.up,z.n-z.up)+'.':'Sin prueba cargada.')
  set('explain',z?'El modelo con volumen y flujo de compras acertó '+z.hits+'. '+(z.differences===0?'Ambos modelos indicaron el mismo sentido en todas las horas filtradas. ':'')+(z.n<100?'Muestra inferior a 100 señales. ':'')+'El registro de Kraken se evalúa aparte.':'')
  const r=z?.peers
  set('peerScore',r?.n?key+'/USDT · Con otros activos, '+r.hits+' aciertos de '+r.n+' ('+percent(r.hits/r.n)+'). Con '+key+' solo, '+r.alone+' de '+r.n+'. Las predicciones discreparon en '+r.changed+' de esas horas. Sin filtro, '+r.allHits+' y '+r.allAlone+' de '+r.hours+', respectivamente.':'Sin comparación verificada.')
}
function receipts(s,d,q){
  const rows=s?.recent||[]
  const first=rows[0]
  const current=first&&first.slot<=report.now&&first.slot+3600>report.now
  const next=report?when(report.now-report.now%3600+3600):''
  const state={hit:'Acierto',miss:'Fallo',pass:'Sin señal',pending:'Pendiente',incomplete:'Sin cálculo',missing:'Sin cierre',flat:'Empate'}
  const active=q?.price&&current&&first.outcome==='pending'&&first.side
  set('signal',!q?.price||!s?'Sin lectura verificada':active?(first.side>0?'Sesgo al alza':'Sesgo a la baja')+' · Cierre a las '+when(first.slot+3900)+' Quito':current?state[first.outcome]:'Próxima evaluación a las '+next+' Quito')
  set('explainCall',current&&Number.isFinite(first.p)?'Estimación de subida al registrar la hora · '+percent(first.p)+'. '+(first.side===0?'Quedó entre 45 % y 55 %, por eso el modelo se abstuvo. ':'')+'La estimación es distinta de la tasa de aciertos medida.':'')
  set('windowNote',s?.protocol===2?'Versión 2 · La lectura de las 10:00 se mide de 10:05 a 11:05, por ejemplo. Así el precio inicial llega después del cálculo. '+s.excluded+' registros horarios anteriores de '+key+' quedan fuera del recuento.':'')
  set('targetAsset',s?.progress?key+'/USD · Desde el inicio de la versión 2 en Kraken. Cada método se mide por separado.':'Registro aún sin verificar.')
  $('targetRows').replaceChildren()
  for(const [title,m] of [['Modelo de precios',s?.progress],['Libro y operaciones',s?.flowTest?.progress]]){
    if(!m)continue
    const block=node('article')
    block.append(node('h3',title+' · '+(m.goal?'Meta observada':'Sin validar')))
    const score=m.n?m.hits+' de '+m.n+(m.n>=100?' ('+percent(m.hits/m.n)+')':''):'Sin cierres evaluables'
    block.append(node('p',score+' · '+Math.max(0,100-m.n)+' cierres para completar el mínimo de 100.'))
    block.append(node('p',m.weeks+' semanas con resultados · '+Math.floor(m.span/86400)+' días · '+percent(m.coverage)+' de las horas registradas con señal · '+m.missing+' sin cierre.'))
    if(m.n)block.append(node('p','La mejor dirección constante habría acertado '+m.constant+' de '+m.n+'.'))
    $('targetRows').append(block)
  }
  set('live',s?'Kraken · '+(s.n?s.hits+' aciertos de '+s.n+' señales cerradas'+(s.n>=100?' ('+percent(s.hits/s.n)+')':'')+'. '+s.above+' cubrieron el diferencial.':'Aún sin señales cerradas que puedan evaluarse.')+' '+s.hours+' horas registradas y '+s.missing+' señales sin cierre verificable.':'No se pudo comprobar el registro.')
  const flow=s?.flowTest, signal=flow?.latest
  const live=signal?.outcome==='pending'&&q?.price&&signal.slot+3900>report.now
  set('flowTestResult',signal?'Registro del '+when(signal.slot,true)+' · '+(live?(signal.side===1?'Presión compradora':'Presión vendedora'):state[signal.outcome]) +'.':'Aún sin observaciones a la hora en punto.')
  set('flowTestStats',flow?.n?flow.hits+' aciertos de '+flow.n+' señales. '+flow.above+' cubrieron el diferencial. La dirección constante habría acertado '+Math.max(flow.up,flow.n-flow.up)+'.':'Aún sin señales con cierre verificable.')
  const z=d?.recentAudit
  set('recentStudy',z?'Prueba reciente de '+key+'/USD con Kraken · '+(z.n?z.hits+' aciertos en '+z.n+' señales de '+z.hours+' horas con movimiento. ':'El filtro descartó las '+z.hours+' horas con movimiento. ')+(z.n?'La dirección mayoritaria acertó '+Math.max(z.up,z.n-z.up)+' de ellas. ':'')+'Es una reconstrucción histórica con cierres horarios.':'Prueba reciente de Kraken pendiente de verificación.')
  $('receiptsList').replaceChildren()
  if(!rows.length)set('receiptsList','Se guarda una lectura a la hora en punto. Los resultados aparecen después del cierre.')
  for(const r of rows)line('receiptsList',when(r.issued,true,true)+(r.side>0?' · Subida':r.side<0?' · Bajada':''),state[r.outcome])
}
function compare(){
  const s=report?.legacy?.find(x=>x.symbol===$('otherSymbol').value)
  const list=$('otherRows')
  list.replaceChildren()
  if(!s?.methods){set('deltaText','Sin registros comprobados.');return}
  const labels={context:'Contexto de mercado',ensemble:'Conjunto de modelos',bayes:'Bayesiano',trend:'Supertrend',neural:'Red neuronal'}
  for(const [key,label] of Object.entries(labels)){
    const r=s.methods[key]
    if(!r?.n)continue
    const block=node('div')
    block.className='strategyRow'
    const title=node('span',label)
    const majority=Math.max(r.up,r.n-r.up)
    const gap=r.hits-r.base
    title.append(node('small','Mismas '+r.n+' horas · '+r.disagreements+' desacuerdos'))
    const detail=node('span',r.hits+' de '+r.n+' · '+percent(r.hits/r.n))
    detail.append(node('small','Principal '+r.base+' · Constante '+majority))
    block.append(title,detail)
    const diff=node('b',(gap>0?'+':'')+gap)
    diff.className=gap>0?'pos':gap<0?'neg':''
    block.append(diff);list.append(block)
  }
  set('deltaText','La última columna mide los aciertos de ventaja frente al principal. La referencia constante elige la dirección más frecuente de esas mismas horas. Cada fila puede cubrir una muestra distinta.')
}
$('otherSymbol').onchange=compare

const legacyNames={BTCUSD:'Bitcoin',EURUSD:'Euro / dólar',GBPUSD:'Libra / dólar',NAS100:'Nasdaq · NQ',XAUUSD:'Oro · GC'}
function others(list,t){
  $('traditional').replaceChildren()
  if(!list?.length){set('traditional','Las lecturas de la mesa están pendientes de verificación.');return}
  const clock=new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',weekday:'short',hour:'numeric',hourCycle:'h23'})
  const ny=Object.fromEntries(clock.formatToParts(new Date(t*1000)).map(k=>[k.type,k.value]))
  for(const x of list){
    const a=node('a')
    a.href='/mesa/inicio?s='+x.symbol+'&modo=mesa'
    const weekend=x.symbol!=='BTCUSD'&&(ny.weekday==='Sat'||(ny.weekday==='Fri'&&+ny.hour>=17)||(ny.weekday==='Sun'&&+ny.hour<(x.symbol.endsWith('USD')&&x.symbol!=='XAUUSD'?17:18)))
    const last=x.lastQuote
    const label=weekend?'Pausa semanal':last&&t-last.at<4200?'Último registro':'Lectura anterior'
    a.append(node('b',legacyNames[x.symbol]+' ↗'),node('span',label),
      node('strong',x.n?percent(x.hits/x.n):'—'),node('small',x.hits+' aciertos de '+x.n),node('small','Referencia constante · '+Math.max(x.up,x.n-x.up)),
      node('small',last?'Registro del '+when(last.at,true)+' Quito':'Sin hora confirmada'))
    if(x.fx)a.append(node('small','Swissquote · '+fmt(x.fx.mid,5)+' · '+when(x.fx.stamp,true)))
    else if(last)a.append(node('small','Precio registrado · '+fmt(last.price,['EURUSD','GBPUSD'].includes(x.symbol)?5:2)))
    if(x.position)a.append(node('small','CFTC · '+signed(x.position.value)+' · '+x.position.asOf))
    $('traditional').append(a)
  }
}
function render(){
  const rows=report?.quotes
  const q=rows?.find(x=>x.pair===full(key))
  const d=report?.selected
  const total=rows?.filter(x=>!!x.price).length||0
  paintTiles(rows);scanBoard();priceCard(q,d);derivative(report?.futures);receipts(report?.live,d,q);evidence();others(report?.legacy,report?.now);compare()
  set('status',report?total+' de 6 cotizaciones · '+when(report.now,false,true)+' Quito':'Consultando cotizaciones…')
  const issue=report&&(!q?.price||!d?.bars||!d?.book||!Number.isFinite(d?.flow))
  $('problem').hidden=!issue
  if(issue)set('problem',!q?.price?'La cotización está pendiente de verificación.':'Faltan datos para esta lectura. Los campos sin verificar quedan en blanco.')
}
function unavailable(){
  report=null;render()
  $('problem').hidden=false
  set('problem','No se pudo renovar la información. Las cotizaciones quedan ocultas hasta recibir datos recientes.')
  set('status','Sin actualización verificada')
}
async function refresh(){
  busy?.abort()
  const controller=new AbortController(),token=++epoch
  busy=controller
  const timer=setTimeout(()=>controller.abort(),13000)
  $('reload').setAttribute('aria-busy','true')
  try{
    const r=await fetch('/mesa/spot/pulso?par='+key,{cache:'no-store',signal:controller.signal})
    if(!r.ok)throw Error()
    const data=await r.json()
    if(epoch!==token)return
    if(data.pair!==full(key)||!Array.isArray(data.quotes)||!Number.isFinite(data.now)||data.quotes.some(q=>q.price&&(!Number.isFinite(q.stamp)||data.now-q.stamp>100||q.stamp>data.now+2||q.currency!=='USD')))throw Error()
    report=data;stamp=Date.now();render()
  }catch{if(epoch===token)unavailable()}
  finally{clearTimeout(timer);if(epoch===token){busy=null;$('reload').setAttribute('aria-busy','false')}}
}
for(const symbol of symbols){
  const b=node('button')
  b.id='market'+symbol;b.className='tile';b.dataset.symbol=symbol
  b.onclick=()=>{
    const url=new URL(location.href)
    url.searchParams.set('par',symbol)
    history.replaceState(null,'',url)
    if(symbol!==key){
      key=symbol
      report=null;render()
    }
    refresh()
  }
  $('assets').append(b)
}
for(const b of document.querySelectorAll('[data-period]'))b.onclick=()=>{period=b.dataset.period;evidence()}
$('reload').onclick=refresh
document.addEventListener('visibilitychange',()=>{if(!document.hidden){if(Date.now()-stamp>60000)unavailable();refresh()}})
setInterval(()=>{if(!document.hidden&&!busy)refresh()},30000)
if(location.hash==='#redes')$('redes').open=true
render();refresh()

// Consult the public perpetual contracts only when the reader opens this section.
const sectorNames={all:'Todos',materias:'Materias primas',indices:'Índices',divisas:'Divisas',acciones:'Acciones'}
let world=null,sector='all',fetchingWorld=false,worldReceived=0
function drawWorld(){
  $('globalTabs').replaceChildren()
  $('globalRows').replaceChildren()
  const rows=world?.rows||[]
  $('globalCSV').disabled=!rows.some(r=>!!r.last)
  if(!world){set('globalNote','');return}
  const visible=['all',...new Set(rows.map(r=>r.group))]
  if(!visible.includes(sector))sector='all'
  for(const code of visible){
    const btn=node('button',sectorNames[code])
    btn.dataset.sector=code
    btn.setAttribute('aria-pressed',String(sector===code))
    btn.onclick=()=>{sector=code;drawWorld()}
    $('globalTabs').append(btn)
  }
  const selected=rows.filter(r=>sector==='all'||sector===r.group).sort((a,b)=>(b.n||0)-(a.n||0))
  const recent=selected.filter(r=>r.n>0).length,missing=selected.filter(r=>!!r.error).length
  set('globalState',recent+' de '+selected.length+' con operaciones entre '+when(world.slot-300)+' y '+when(world.slot)+' Quito.'+(missing?' Sin verificar · '+missing+'.':''))
  for(const r of selected){
    const row=node('div')
    row.className='worldRow'
    const title=node('b',r.label),price=node('span',r.last?value(r.close):'—')
    title.append(node('small',r.coin))
    price.append(node('small',r.last?when(r.last):r.error?'Sin datos':'Sin cierre'))
    const move=node('span',Number.isFinite(r.hour)?signed(r.hour):'—')
    move.className=r.hour>0?'pos':r.hour<0?'neg':''
    row.append(title,price,move,node('strong',fmt(r.n,0)))
    $('globalRows').append(row)
  }
  set('globalNote','Último cierre de cinco minutos con transacciones durante la hora, en las unidades del contrato. La variación exige cierres con operaciones en ambos extremos. El CSV incluye todos los grupos. Corte del '+when(world.slot,true)+' Quito.')
}
async function worldRefresh(){
  if(fetchingWorld||!$('global').open||document.hidden)return
  fetchingWorld=true
  $('globalReload').disabled=true
  const c=new AbortController(),timer=setTimeout(()=>c.abort(),18000)
  set('globalState','Consultando operaciones cerradas…')
  try{
    const res=await fetch('/mesa/spot/global',{signal:c.signal,cache:'no-store'})
    if(!res.ok)throw Error()
    const data=await res.json(),clock=Date.parse(res.headers.get('date'))/1000
    if(!Number.isFinite(clock)||!Number.isInteger(data.slot)||data.slot%300||clock-data.slot>330||clock<data.slot-2||
      !Array.isArray(data.rows)||!data.rows.length||data.rows.some(r=>!/^xyz:[A-Z0-9]+$/.test(r.coin)||!sectorNames[r.group]))throw Error()
    world=data;worldReceived=Date.now()
  }catch{
    world=null
    set('globalState','Sin una consulta reciente. Vuelve a intentarlo en unos minutos.')
  }finally{clearTimeout(timer);fetchingWorld=false;$('globalReload').disabled=false;drawWorld()}
}
$('global').ontoggle=()=>{if($('global').open)worldRefresh()}
$('globalReload').onclick=worldRefresh
$('globalCSV').onclick=()=>{
  if(!world)return
  const iso=s=>s?new Date(1000*s).toISOString():''
  const csv=['contrato,corte_utc,ultimo_intervalo_utc,cierre,cambio_15min_fraccion,cambio_1h_fraccion,operaciones_5min,intervalos_con_operaciones_1h,operaciones_observadas_1h,estado']
  for(const r of world.rows)csv.push([r.coin,iso(world.slot),iso(r.last),r.close,r.short,r.hour,r.n,r.intervals,r.trades,r.error?'sin_datos':r.n?'con_operaciones':'sin_operaciones_confirmadas'].join(','))
  const a=node('a')
  a.href=URL.createObjectURL(new Blob([csv.join('\r\n')+'\r\n'],{type:'text/csv;charset=utf-8'}))
  a.download='AliceLabs-contratos-'+world.slot+'.csv'
  a.click();setTimeout(()=>URL.revokeObjectURL(a.href),10000)
}
function worldTick(){
  if(document.hidden||!$('global').open||fetchingWorld)return
  if(world&&Date.now()-worldReceived>330000){world=null;drawWorld()}
  if(!world||Date.now()/1000-world.slot>=305)worldRefresh()
}
setInterval(worldTick,30000)
document.addEventListener('visibilitychange',worldTick)
if(location.hash==='#global')$('global').open=true
