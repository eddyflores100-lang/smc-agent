import {performancePanel} from './performance.js'
import './account.js'
const $=id=>document.getElementById(id)
const assets={EURUSD:'Euro / dólar',GBPUSD:'Libra / dólar',BTCUSD:'Bitcoin / dólar',XAUUSD:'Oro · futuros GC',NAS100:'Nasdaq 100 · futuros NQ'}
const fmt=(x,d=2)=>x.toLocaleString('es-EC',{minimumFractionDigits:d,maximumFractionDigits:d})
const date=(x,day=false)=>new Date(x).toLocaleString('es-EC',{timeZone:day?'UTC':'America/Guayaquil',day:'2-digit',month:'short',...day?{}:{hour:'2-digit',minute:'2-digit',hour12:false}})
const signed=x=>(x>0?'+':'')+fmt(x)
const stats=items=>'<div class="stats">'+items.map(([name,value])=>'<div><small>'+name+'</small><b>'+value+'</b></div>').join('')+'</div>'
const requested=new URLSearchParams(location.search).get('s')
let symbol=Object.hasOwn(assets,requested)?requested:'BTCUSD',data,seq=0
function chart(history){
  const values=history.map(h=>h[1]),min=Math.min(...values),max=Math.max(...values)
  const points=values.map((v,i)=>[i*600/(values.length-1),174-160*(v-min)/(max-min||1)])
  const line=points.map(([x,y])=>x.toFixed(1)+','+y.toFixed(1)).join(' ')
  return '<svg role="img" aria-label="Últimos 64 cierres horarios" viewBox="0 0 604 190"><defs><linearGradient id="g" x1="0" x2="0" y1="0" y2="1"><stop stop-color="#39c9ac" stop-opacity=".34"/><stop offset="1" stop-color="#39c9ac" stop-opacity="0"/></linearGradient></defs><path d="M0 14H600M0 94H600M0 174H600" stroke="currentColor" opacity=".13" stroke-dasharray="4 4"/><polygon fill="url(#g)" points="0,190 '+line+' 600,190"/><polyline points="'+line+'" stroke="var(--teal)" fill="none" stroke-width="2.6"/><circle cx="600" cy="'+points.at(-1)[1]+'" r="4" fill="var(--teal)"/></svg>'
}
function view(d){
  const m=d.model,e=m?.estimate,s=m?.stats,dp=['EURUSD','GBPUSD'].includes(d.symbol)?5:2
  const f=x=>fmt(x,dp),tag=assets[d.symbol]
  const live=d.performance?.local
  const good=live?.count>=60&&live.brier<.25&&live.hits>live.ref&&live.hits/live.count>.5
  const strong=good&&e&&m?.gravity?.signal===Math.sign(e.p-.5)&&Math.abs(e.p-.5)>=.15
  let chartHTML='<p class="warn">Sin serie verificable. Se excluyeron los datos simulados.</p>'
  if(m)chartHTML='<div class="row"><span class="value">'+f(m.price)+'</span><span class="pill '+(m.change>=0?'pos':'neg')+'">'+signed(m.change)+' % · 24 velas</span></div>'+
    chart(m.history)+'<div class="row"><small>'+date(m.history[0][0]*1000+3600000)+'</small><small>'+date(m.closed*1000)+'</small></div>'+
    '<p>Yahoo Finance · '+m.n+' cierres de 1 h. Se muestran los últimos 64 sin intervalos de cierre del mercado.</p>'
  let result='<p class="warn">'+(!m?'No hay datos suficientes.':m.stale?'Último cierre desactualizado. Estimación suspendida.':'Faltan cinco intervalos continuos o suficientes ejemplos comparables.')+'</p>'
  if(e)result='<div class="value">'+fmt(e.p*100,1)+' % <small>AL ALZA</small></div>'+
    '<div class="track"><i style="width:'+e.p*100+'%"></i></div><div class="row"><span class="pos">'+e.up+' subidas</span><span>'+(e.total-e.up)+' sin subida</span></div>'+
    '<p>La probabilidad ajustada se acerca al 50 % cuando el historial aporta poca evidencia. Los recuentos muestran los 36 episodios originales.</p>'+
    stats([['P10',f(e.low)],['Mediana',f(e.median)],['P90',f(e.high)]])
  if(s)result+=stats([['Base histórica',s.hits+' / '+s.count],['Dirección',fmt(100*s.hits/s.count,1)+' %'],['Brier',fmt(s.brier,3)]])
  if(s)result+='<p>Brier original '+fmt(s.rawBrier,3)+' · Ajustado '+fmt(s.brier,3)+' · Cobertura del rango '+fmt(s.coverage*100,1)+' %.</p>'
  let summary=!e?'Se suspende la estimación de la próxima hora.':strong?'Hay una inclinación histórica '+(e.p>.5?'alcista':'bajista')+' en esta muestra.':'La evidencia es insuficiente para activar una señal.'
  if(s)summary+=' '+(s.brier<.25?'El error probabilístico fue menor que':'El error probabilístico fue igual o mayor que')+' el de asignar siempre 50 % a una subida (Brier 0,250).'
  const {fx,treasury:t,bitcoin:b,kraken:k,mood:r,gold:g,sofr,canada,odds}=d
  if(d.symbol==='BTCUSD'&&k&&b)summary+=' La diferencia entre Kraken y Coinbase es de '+fmt(Math.abs(k.value/b.value-1)*100,3)+' %.'
  if(d.symbol==='XAUUSD'&&g)summary+=' El oro al contado cotiza a '+fmt(g.value)+' USD. El gráfico usa futuros, que pueden tener otra fecha de entrega y otro precio.'
  if(d.symbol==='NAS100')summary+=' Los futuros de Nasdaq y el índice al contado pueden diferir.'
  if(dp===5&&fx&&m)summary+=' El último cierre se sitúa un '+signed((m.price/(d.symbol==='EURUSD'?fx.eur:fx.gbp)-1)*100)+' % frente a la referencia diaria del BCE.'
  if(sofr)summary+=' La tasa SOFR varió '+(sofr.change>0?'+':'')+sofr.change+' puntos básicos frente al día previo.'
  if(d.symbol==='BTCUSD'&&odds&&e&&odds.start===m.closed)summary+=' La probabilidad implícita de subida en Polymarket difiere en '+fmt(Math.abs(odds.probability-e.p)*100,1)+' puntos de la estimación de SMC. La hora está en curso y las reglas de precio difieren.'
  if(d.cpi&&d.jobs)summary+=' En EE. UU., la inflación interanual fue del '+fmt(d.cpi.value,1)+' % y el desempleo del '+fmt(d.jobs.value,1)+' %. Son referencias mensuales.'
  if(t)summary+=' El rendimiento a 10 años está '+Math.abs(t.spread)+' puntos básicos '+(t.spread>=0?'por encima':'por debajo')+' del de 2 años.'
  const feed=(name,url,o,value,note,daily=false)=>{
    const old=o&&Date.now()-Date.parse(o.date)>(o.month?75*86400000:daily?5*86400000:900000)
    return '<div class="feed"><a target="_blank" rel="noreferrer" href="'+url+'">'+name+' ↗</a>'+
      (o?'<b>'+value+'</b><p>'+note+'</p><small class="'+(old?'warn':'')+'">'+(old?'Dato anterior · ':'')+(o.month?new Date(o.date).toLocaleDateString('es-EC',{month:'long',year:'numeric',timeZone:'UTC'}):date(o.date,daily))+'</small>':'<p class="warn">Sin respuesta verificable</p>')+'</div>'
  }
  return '<div class="grid"><article><div class="row"><h2>'+tag+'</h2><small>'+d.symbol+'</small></div>'+chartHTML+
    '</article><article><div class="row"><h2>Próxima hora</h2><span class="pill '+(strong?'pos':'warn')+'">'+(strong?'Sesgo histórico':'Sin señal')+'</span></div>'+result+'</article></div>'+
    '<article class="full"><h2>Efectividad y agentes</h2>'+performancePanel({...m,symbol:d.symbol},d.performance,true)+'</article>'+
    '<article class="full"><h2>Lectura del mercado</h2><p>'+summary+'</p><div class="sources">'+
    feed('Fed de Nueva York · EFFR','https://www.newyorkfed.org/markets/reference-rates/effr',d.effr,d.effr&&fmt(d.effr.value)+' %','Tasa efectiva de fondos federales',true)+
    (d.symbol==='BTCUSD'?[['Coinbase',d.coinDepth,'https://exchange.coinbase.com/trade/BTC-USD'],['Kraken',d.krakenDepth,'https://pro.kraken.com/app/trade/btc-usd']].map(([name,book,url])=>feed(name+' · profundidad',url,book,book&&signed(book.imbalance*100)+' %',book?'Balance de volumen comprador y vendedor en diez niveles. Diferencial '+fmt(book.spread,3)+' pb. Instantánea, sin voto en el pronóstico.':'')).join(''):'')+
    feed('Tesoro de EE. UU.','https://home.treasury.gov/treasury-daily-interest-rate-xml-feed',t,t&&'2 años '+fmt(t.two)+' % · 10 años '+fmt(t.ten)+' %','Curva de rendimientos en USD',true)+
    feed('BCE · Frankfurter','https://frankfurter.dev/',fx,fx&&'EUR '+fmt(fx.eur,5)+' · GBP '+fmt(fx.gbp,5),'USD por unidad · referencia diaria',true)+
    feed('Gold API','https://gold-api.com/',g,g&&fmt(g.value)+' USD','Oro al contado · onza troy')+
    feed('Coinbase','https://api.exchange.coinbase.com/products/BTC-USD/ticker',b,b&&fmt(b.value)+' USD','BTC/USD · última transacción')+
    feed('Kraken','https://api.kraken.com/0/public/Ticker?pair=XBTUSD',k,k&&fmt(k.value)+' USD','BTC/USD · hora de consulta')+
    feed('Alternative.me','https://alternative.me/crypto/fear-and-greed-index/',r,r&&r.value+' / 100','Sentimiento cripto · de miedo a codicia',true)+
    feed('BLS · Inflación de EE. UU.','https://data.bls.gov/timeseries/CUUR0000SA0',d.cpi,d.cpi&&fmt(d.cpi.value,1)+' %','IPC urbano · variación interanual',true)+
    feed('BLS · Empleo de EE. UU.','https://data.bls.gov/timeseries/LNS14000000',d.jobs,d.jobs&&fmt(d.jobs.value,1)+' %','Tasa de desempleo ajustada por estacionalidad',true)+
    feed('Banco de Canadá','https://www.bankofcanada.ca/rates/exchange/daily-exchange-rates/',canada,canada&&'EUR '+fmt(canada.eur,5)+' · GBP '+fmt(canada.gbp,5),'USD por unidad · cruces vía CAD',true)+
    feed('Reserva Federal de Nueva York','https://www.newyorkfed.org/markets/reference-rates/sofr',sofr,sofr&&fmt(sofr.value)+' %','SOFR · financiación garantizada',true)+
    feed('Polymarket · BTC',odds?'https://polymarket.com/event/'+odds.slug:'https://polymarket.com/',odds,odds&&fmt(odds.probability*100,1)+' % de subida','Precio implícito · hora en curso')+
    '</div><details><summary>Cómo se evalúa el informe</summary><p>Se comparan los retornos de 1, 3 y 5 horas ajustados por volatilidad y el logaritmo de la volatilidad de 5 horas. Cada prueba usa los 36 vecinos más cercanos disponibles hasta entonces. Un ajuste secuencial reduce la distancia al 50 % según el error histórico, sin consultar el cierre futuro. Se evalúan hasta 96 intervalos previos sin saltos en las ventanas. P10 y P90 son percentiles empíricos, sin garantía de cobertura.</p><p>Una subida exige un cierre superior al anterior. El Brier es el promedio del error cuadrático de la probabilidad. Menor es mejor. Una señal exige 50 pruebas, más de 50 % de aciertos, Brier inferior a 0,25 y 65 % en una dirección. Este análisis no estima rentabilidad ni descuenta costos. Los once indicadores externos dan contexto y no intervienen en las órdenes. La práctica utiliza exclusivamente cotizaciones y velas del bróker.</p></details></article>'
}
async function refresh(){
  document.querySelector('.back').href='/mesa/inicio?s='+symbol
  const id=++seq
  data=null
  $('symbols').replaceChildren(...Object.keys(assets).map(s=>{
    const btn=document.createElement('button')
    btn.textContent=s;btn.setAttribute('aria-pressed',String(s===symbol))
    btn.onclick=()=>{symbol=s;history.replaceState(null,'','/mesa?s='+s);refresh()}
    return btn
  }))
  $('notice').textContent='Contrastando datos de '+symbol+'…'
  $('content').replaceChildren()
  $('pdf').disabled=$('json').disabled=$('reload').disabled=true
  try{
    const response=await fetch('/mesa/report?s='+symbol,{signal:AbortSignal.timeout(18000)})
    const d=await response.json()
    if(seq!==id)return
    if(!response.ok||d.symbol!==symbol)throw Error()
    $('content').innerHTML=view(d)
    if(d.ai){
      const article=document.createElement('article')
      article.className='full'
      const title=document.createElement('h2'), note=document.createElement('p'), meta=document.createElement('small')
      title.textContent='Interpretación de SMC'
      note.textContent=d.ai.note
      meta.textContent=d.ai.provider+' · '+date(d.ai.generated)+' Quito'
      article.append(title,note,meta)
      $('content').querySelector('.grid').after(article)
    }
    data=d
    $('notice').textContent='Corte del informe · '+date(d.asOf)+' Quito   /   '+[d.treasury,d.fx,d.gold,d.bitcoin,d.kraken,d.mood,d.canada,d.sofr,d.odds,d.cpi,d.jobs,d.effr,d.coinDepth,d.krakenDepth].filter(Boolean).length+' de '+(d.symbol==='BTCUSD'?14:12)+' indicadores externos'
    $('pdf').disabled=$('json').disabled=false
  }catch{if(seq===id)$('notice').textContent='No se pudo generar el informe. Vuelve a actualizar.'}
  finally{if(seq===id)$('reload').disabled=false}
}
$('reload').onclick=refresh
$('pdf').onclick=()=>window.print()
$('json').onclick=()=>{
  const link=document.createElement('a')
  link.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}))
  link.download='SMC-'+symbol+'-'+data.asOf.slice(0,10)+'.json';link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),1000)
}
refresh()