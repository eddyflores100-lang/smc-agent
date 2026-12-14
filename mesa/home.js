import {renderChart} from './chart.js'
import './account.js'
import {panel,technical,intervals,mini} from './desk.js'
const $=id=>document.getElementById(id)
const symbols={
 BTCUSD:['Bitcoin','₿','#ffb859','COINBASE:BTCUSD','COINBASE-BTCUSD'],
 EURUSD:['Euro / dólar','€','#7cb6ff','FX:EURUSD','FX-EURUSD'],
 GBPUSD:['Libra / dólar','£','#bd9afe','FX:GBPUSD','FX-GBPUSD'],
 XAUUSD:['Oro · futuros','Au','#eac974','OANDA:XAUUSD','OANDA-XAUUSD'],
 NAS100:['Nasdaq · futuros','NQ','#5adbd9','NASDAQ:NDX','NASDAQ-NDX']}
const paths={
  candles:'M6 3v4m0 10v4M3 7h6v10H3zM17 2v3m0 9v6M14 5h6v9h-6z',
  area:'M3 3v18h18M5 16l5-7 4 4 7-9',
  refresh:'M21 4v6h-6M3 20v-6h6M4 9a8 8 0 0114-3l3 4M20 15a8 8 0 01-14 3l-3-4',
  expand:'M9 3H3v6M15 3h6v6M3 15v6h6M21 15v6h-6',
  list:'M8 5h13M8 12h13M8 19h13M3 5h.2M3 12h.2M3 19h.2',
  compare:'M4 6h16l-4-4M20 18H4l4 4M4 6v6M20 18v-6',
  report:'M5 3h10l4 4v14H5zM9 12h6M9 16h4M14 3v5h5',
  bot:'M5 8h14a2 2 0 012 2v9H3v-9a2 2 0 012-2M12 8V3M9 13v2m6-2v2',
  ai:'M10 4l2.2 6L18 12l-5.8 2.2L10 20l-2.2-5.8L2 12l5.8-2zM19 2v6M16 5h6'
}
const icon=k=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+paths[k]+'"/></svg>'
for(const k of ['candles','area','refresh','expand'])$(k).innerHTML=icon(k)
$('candles').setAttribute('aria-pressed','true')
document.querySelectorAll('#mobile a').forEach((a,i)=>a.insertAdjacentHTML('afterbegin',icon(['area','list','ai','compare','report'][i])))
const money=(n,s=symbol)=>Number(n).toLocaleString('es-EC',{minimumFractionDigits:/^(EUR|GBP)/.test(s)?5:2,maximumFractionDigits:/^(EUR|GBP)/.test(s)?5:2})
const percent=n=>(100*n).toLocaleString('es-EC',{minimumFractionDigits:1,maximumFractionDigits:1})+' %'
const change=n=>(n>0?'+':'')+Number(n).toFixed(2).replace('.',',')+' %'
const clock=n=>new Date(n).toLocaleTimeString('es-EC',{hour12:false,hour:'2-digit',minute:'2-digit',timeZone:'America/Guayaquil'})
const requested=new URLSearchParams(location.search).get('s')
let symbol=Object.hasOwn(symbols,requested)?requested:'BTCUSD',tf='1h',seq=0,data=null,comparison=null,prices=[],loading=false
function quotes(){
  for(const [s,[name,badge,color]] of Object.entries(symbols)){
    const item=(s===symbol&&data)?data:prices.find(x=>x.id===s&&x.source==='yahoo')
    let b=$('pick'+s)
    if(!b){
      b=document.createElement('button');b.className='pick';b.id='pick'+s
      b.onclick=()=>{select(s);if(innerWidth<800)$('grafico').scrollIntoView({block:'start'})}
      $('list').append(b)
    }
    b.setAttribute('aria-pressed',String(symbol===s))
    b.innerHTML='<span><span class="coin" style="--color:'+color+'">'+badge+'</span><span><b>'+s+'</b><em>'+name+'</em></span></span>'+mini(s)+'<div><b>'+(item?money(item.price,s):'—')+'</b><em class="'+(item?.changePct>=0?'pos':'neg')+'">'+(item?change(item.changePct):'—')+'</em></div>'
  }
}
function redraw(){
  $('blank').hidden=!!data
  if(data){
    technical(data,tf,money)
    $('price').textContent=money(data.price)
    $('stamp').textContent='Consulta '+clock(Date.now())+' · Quito'
    $('delta').className=data.changePct>=0?'pos':'neg'
    $('delta').textContent=change(data.changePct)
    const at=data.asOf*1000,age=Date.now()-at
    $('time').textContent='Yahoo Finance · '+(age>86400000?new Date(at).toLocaleDateString('es-EC')+' ':'')+clock(at)+' Quito'+(age>15*60*1000?' · Posible retraso':'')+' · Desliza para explorar'
  }
  renderChart(data?{data,comparison,tf,format:money}:null)
}
function ref(name,value,note,color,p){
  return '<div class="ref"><span><i style="background:'+color+'"></i>'+name+'</span><b>'+value+'</b></div>'+
   (p!=null?'<div class="meter"><i style="background:'+color+';width:'+Math.round(p*100)+'%"></i></div>':'')+
   '<p class="desc">'+note+'</p>'
}
function explain(d){
  panel(d,money,percent,clock)
  $('details').hidden=!d
  $('explain').replaceChildren()
  if(!d){$('fastStats').textContent='Sin pronóstico verificable';$('pred').textContent='No se pudo verificar la serie horaria.';$('comparison').textContent='No hay datos horarios verificables. Vuelve a actualizar.';return}
  const e=d.estimate,o=d.odds,t=d.trend,sc=d.score,live=d.live
  const opinion=e?Math.sign(e.p-.5):0
  const same=opinion===t.dir
  const ST=t.dir===1?'alcista':'bajista'
  let text=ref('SMC · alza',e?percent(e.p):'En pausa',e?e.up+' subidas en 36 casos · Mediana '+money(e.median):live?'Faltan intervalos continuos.':'El último cierre está desactualizado.','#59e6c2',e?.p)
  text+=ref('Supertrend',live?(t.dir===1?'Alcista':'Bajista'):'Histórico','Cálculo local · Banda a '+money(t.line)+' · ATR 10 × 3','#b49aff')
  if(o)text+=ref('Polymarket · alza',percent(o.probability),'Probabilidad implícita · '+clock(o.date)+' · <a target="_blank" rel="noreferrer" href="https://polymarket.com/event/'+o.slug+'">Fuente ↗</a>','#82bcff',o.probability)
  else if(symbol==='BTCUSD')text+=ref('Polymarket','Sin dato','No se pudo verificar la referencia de esta hora.','#82bcff')
  $('comparison').innerHTML=text
  const say=(content,cls='')=>{const p=document.createElement('p');p.className=cls;p.textContent=content;$('explain').append(p)}
  const title=!live?'Mercado sin actualizar':!opinion?'Sin dirección clara':same?'Por qué coinciden':'Por qué difieren'
  $('explain').innerHTML='<h3>'+icon('ai')+title+'</h3>'
  if(!live)say('No comparamos precios antiguos con una expectativa actual.')
  else{
    say('El cierre de '+money(d.price)+' quedó '+(t.dir===1?'por encima':'por debajo')+' de la banda violeta. Supertrend mantiene el sesgo '+ST+'.')
    if(e?.active)say('El modelo adaptativo pondera los agentes según sus errores previos. '+(same?'Coincide con Supertrend.':'Difiere de Supertrend.'))
    else if(e)say('SMC compara retornos y volatilidad, y ajusta su probabilidad según los errores previos. En '+e.up+' de los 36 casos, la hora siguiente cerró más arriba. '+(e.p===.5?'Hay un empate.':same?'Ambos métodos apuntan en la misma dirección.':'La frecuencia histórica apunta en sentido contrario a la tendencia.'))
    else say('SMC se abstiene hasta tener suficientes velas cerradas y comparables.')
    if(o&&e&&o.start===d.closed){
      const diff=Math.abs(o.probability-e.p)*100
      say('Polymarket '+(Math.sign(o.probability-.5)===opinion?'coincide en dirección':'muestra otra lectura')+' con una diferencia de '+diff.toFixed(1).replace('.',',')+' puntos. El precio del contrato cambia durante la hora y '+(o.twap?'se liquida con el promedio de 60 segundos de Chainlink.':'usa su propia regla de liquidación.'))
    }
    const back=d.alignment
    if(opinion&&back&&back.count){
      const n=same?back.count-back.conflicts:back.conflicts
      const hits=same?back.smc-back.advantage:back.advantage
      if(n>0)say('En '+n+' casos históricos en los que el modelo base y Supertrend '+(same?'coincidieron':'discreparon')+', SMC acertó la dirección '+hits+' veces'+(same?'.':' y Supertrend '+(n-hits)+'.')+' Se excluyen empates.','verdict')
    }
    if(d.note){say('SMC · '+d.ai.provider+' · '+clock(d.ai.generated)+' Quito','desc');say(d.note,'verdict')}
    else if(e)say('Explicación estadística · basada en datos observados.','desc')
    if(sc.leader&&!same)say('Historial en vivo · '+sc.leader+' ha registrado más aciertos cuando ambos métodos difieren.','verdict')
    if(e&&d.stats&&(d.stats.brier>=.25||d.stats.hits/d.stats.count<=.5||Math.abs(e.p-.5)<.15))say('Señal débil. La muestra o el desempeño histórico no superan todos los filtros.','warn')
  }
  const hist=$('history')
  hist.replaceChildren()
  const line=str=>{const p=document.createElement('p');p.textContent=str;hist.append(p)}
  if(d.stats)line('Prueba retrospectiva de la base SMC · '+d.stats.hits+' aciertos en '+d.stats.count+' intervalos. Brier '+d.stats.brier.toFixed(3)+' frente a 0,250 para un 50 % constante.')
  if(d.alignment?.count)line('Comparación retrospectiva del modelo base sin empates · '+d.alignment.count+' cierres. SMC acertó '+d.alignment.smc+' y Supertrend '+d.alignment.ref+'.')
  line('Registro del Worker · '+sc.logged+' observaciones. '+(sc.count?'En '+sc.count+' cierres comparables, SMC acertó '+sc.smc+' y Supertrend '+sc.ref+'.':'Esperando cierres comparables.'))
  if(sc.external)line('Polymarket apuntó en la dirección del cierre de Yahoo en '+sc.extHits+' de '+sc.external+' horas. No equivale al resultado oficial del contrato.')
  line(sc.leader?'En '+sc.conflicts+' discrepancias tuvo más aciertos '+sc.leader+'.':'El Worker necesita al menos 30 discrepancias resueltas y 10 puntos de diferencia para destacar un método.')
  if(d.run)line('Última revisión · '+clock(d.run)+' Quito. Los resultados no cambian las órdenes.')
}
const api=async url=>{const r=await fetch(url,{cache:'no-store',signal:AbortSignal.timeout(14500)});if(!r.ok)throw Error();return r.json()}
async function refresh(){
  const id=++seq
  loading=true
  const jobs=[
    api('/api/analyze?symbol='+symbol+'&tf='+tf).then(v=>{
      if(id!==seq)return
      if(v.source!=='yahoo'||v.symbol!==symbol||!v.candles?.length||!Number.isFinite(v.price))throw Error()
      const bars=v.candles, last=bars.at(-1), prev=bars.at(-2)
      v.asOf=last.time
      if(prev&&last.time-prev.time<({'5m':300,'15m':900,'1h':3600,'4h':14400})[tf]&&last.high===last.low){
        prev.high=Math.max(prev.high,last.close);prev.low=Math.min(prev.low,last.close);prev.close=last.close;bars.pop()
      }
      data=v;quotes();redraw()
    }).catch(()=>{if(id===seq){data=null;redraw();$('price').textContent='—';$('delta').textContent='';$('time').textContent='';$('blank').textContent='Sin precios verificados. Pulsa el intervalo para reintentar.'}}),
    api('/mesa/compare?s='+symbol).then(v=>{if(id===seq){comparison=v;explain(v);redraw()}}).catch(()=>{if(id===seq){comparison=null;explain(null);redraw()}}),
    api('/api/prices').then(v=>{if(id===seq){prices=v.prices;quotes()}}).catch(()=>{if(id===seq){prices=[];quotes()}})
  ]
  await Promise.allSettled(jobs)
  if(seq===id)loading=false
}
function select(s){
  symbol=s
  history.replaceState(null,'',(symbol==='BTCUSD'?'/':'/mesa/inicio?s='+symbol))
  const [name,badge,color,tv,url]=symbols[s]
  $('name').textContent=name;$('ticker').textContent=s
  $('badge').textContent=badge;$('badge').style.setProperty('--color',color)
  $('price').textContent='—';$('delta').textContent='';$('time').textContent=''
  $('blank').textContent='Cargando precios…'
  $('comparison').textContent='Cargando referencias…';$('explain').replaceChildren();$('details').hidden=true
  for(const id of ['report','reportMobile','reportTop','reportSide'])$(id).href='/mesa?s='+s
  $('tv').replaceChildren();$('embed').textContent='Ver señal de TradingView'
  $('context').textContent='Consulta la valoración técnica de '+tv+' directamente en TradingView. '+(s==='XAUUSD'||s==='NAS100'?'Es una referencia al contado y el gráfico principal usa futuros. ':'')+'La línea violeta es un cálculo local independiente.'
  $('outside').href='https://www.tradingview.com/symbols/'+url+'/technicals/'
  data=null;comparison=null;redraw();quotes();refresh()
  panel(null,money,percent,clock)
  intervals(symbol)
  const item=$('pick'+symbol);if(item)$('list').scrollLeft=Math.max(0,item.offsetLeft-14)
}
for(const [k,label] of Object.entries({'5m':'5 m','15m':'15 m','1h':'1 h','4h':'4 h'})){
  const b=document.createElement('button');b.textContent=label
  b.setAttribute('aria-pressed',String(k===tf))
  b.onclick=()=>{tf=k;for(const v of $('times').children)v.setAttribute('aria-pressed',String(v===b));data=null;$('blank').textContent='Cargando precios…';redraw();refresh()}
  $('times').append(b)
}
const widgetUrl=()=>'https://smc-insights.eddyflores100.workers.dev/mesa/tv?s='+symbol+'&style='+document.documentElement.dataset.style
window.addEventListener('theme-update',()=>{
  const frame=$('tv').querySelector('iframe')
  if(frame&&frame.src!==widgetUrl())frame.src=widgetUrl()
})
$('embed').onclick=()=>{
  if($('tv').children.length){$('tv').replaceChildren();$('embed').textContent='Ver señal de TradingView';return}
  const frame=document.createElement('iframe')
  frame.title='TradingView · '+symbol
  frame.sandbox='allow-same-origin allow-scripts allow-popups allow-popups-to-escape-sandbox'
  frame.referrerPolicy='no-referrer';frame.src=widgetUrl()
  $('tv').append(frame);$('embed').textContent='Ocultar señal'
}
$('refresh').onclick=refresh
$('syncTF').onclick=()=>intervals(symbol,true)
document.addEventListener('spark-ready',quotes)
const updateNav=()=>{
  const anchors=[...document.querySelectorAll('#mobile a[href^="#"]')]
  const visible=anchors.filter(a=>$(a.hash.slice(1)).getBoundingClientRect().top<=innerHeight*.38)
  const active=visible.sort((a,b)=>$(b.hash.slice(1)).getBoundingClientRect().top-$(a.hash.slice(1)).getBoundingClientRect().top)[0]||anchors[0]
  anchors.forEach(a=>a.classList.toggle('on',a===active))
}
addEventListener('scroll',updateNav,{passive:true});updateNav()
select(symbol)
setInterval(()=>{if(!document.hidden&&!loading&&!$('dialog').open)refresh()},60000)
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&!loading&&!$('dialog').open)refresh()})