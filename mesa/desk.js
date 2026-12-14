import {summarize} from './indicators.mjs'
const $=id=>document.getElementById(id)
const icon=path=>'<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+path+'"/></svg>'
const paths={theme:'M21 12a9 9 0 11-9-9 7 7 0 009 9Z',cursor:'M3 12h18M12 3v18M19 12a7 7 0 11-14 0 7 7 0 0114 0Z',level:'M2 12h7m6 0h7M9 9h6v6H9Z',drawline:'M6 18L18 6M2 18h4v4H2zM18 2h4v4h-4z',undo:'M9 4 3 10l6 6M3 10h10a7 7 0 017 7v2',trash:'M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',ruler:'M2 16 16 2l6 6L8 22ZM6 12l3 3m1-7 3 3m1-7 3 3',saveChart:'M4 15v5h16v-5M12 3v12m-5-5 5 5 5-5',syncTF:'M20 4v6h-6M4 20v-6h6M4 9a8 8 0 0114-3l2 4M20 15a8 8 0 01-14 3l-2-4'}
for(const [key,d] of Object.entries(paths))$(key).innerHTML=icon(d)
$('indBtn').insertAdjacentHTML('afterbegin',icon('M3 7h4m4 0h10M3 17h10m4 0h4M7 5h4v4H7zm6 10h4v4h-4z'))
function theme(light){
  document.body.classList.toggle('light',light);$('theme').setAttribute('aria-pressed',String(light))
  window.dispatchEvent(new Event('theme-update'))
}
try{theme(localStorage.getItem('smc.style')==='light')}catch{}
$('theme').onclick=()=>{const next=!document.body.classList.contains('light');theme(next);try{localStorage.setItem('smc.style',next?'light':'dark')}catch{}}
const series={}
export function mini(s){
  const v=series[s]
  if(!v||v.length<5)return ''
  const low=Math.min(...v),range=Math.max(...v)-low||1
  const points=v.map((x,i)=>[i/(v.length-1)*86,31-28*(x-low)/range].join(',')).join(' ')
  return '<svg viewBox="0 0 86 35" class="spark" aria-hidden="true" style="color:var(--'+(v.at(-1)>=v[0]?'up':'down')+')"><polygon fill="currentColor" opacity=".1" points="0,35 '+points+' 86,35"/><polyline fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" points="'+points+'"/></svg>'
}
const frames={'5m':300,'15m':900,'1h':3600,'4h':14400}
const cache=new Map()
async function chart(s,tf,force=false){
  const key=s+tf,old=cache.get(key)
  if(!force&&old&&Date.now()-old.at<60000)return old.bars
  const r=await fetch('/api/analyze?symbol='+s+'&tf='+tf,{signal:AbortSignal.timeout(14000)})
  if(!r.ok)throw Error()
  const d=await r.json()
  if(d.symbol!==s||d.source!=='yahoo')throw Error()
  const bars=d.candles.filter(b=>b.time+frames[tf]<=Date.now()/1000&&[b.high,b.low,b.close].every(Number.isFinite))
  if(bars.length<35)throw Error()
  cache.set(key,{at:Date.now(),bars})
  if(tf==='1h')series[s]=bars.slice(-32).map(b=>b.close)
  return bars
}
let current
async function watch(){
  await Promise.all(['BTCUSD','XAUUSD','EURUSD','NAS100','GBPUSD'].filter(s=>s!==current).map(s=>chart(s,'1h').catch(()=>null)))
  document.dispatchEvent(new Event('spark-ready'))
}
setTimeout(watch,1600)
setInterval(()=>{if(!document.hidden){watch();intervals(current)}},300000)
const tone=n=>n>0?'pos':n<0?'neg':''
const number=(v,d=1)=>Number.isFinite(v)?v.toLocaleString('es-EC',{minimumFractionDigits:d,maximumFractionDigits:d}):'—'
export async function intervals(s,force=false){
  current=s
  $('matrix').innerHTML='<div class="mrow mhead"><span>Periodo</span><span>Tendencia</span><span>RSI</span><span>MACD</span></div>'
  for(const tf of Object.keys(frames)){
    const row=document.createElement('div');row.className='mrow';row.innerHTML='<b>'+tf+'</b><span>…</span>'
    $('matrix').append(row)
    chart(s,tf,force).then(bars=>{
      if(s!==current)return
      if(tf==='1h')document.dispatchEvent(new Event('spark-ready'))
      const m=summarize(bars)
      const age=Date.now()/1000-bars.at(-1).time-frames[tf]
      row.innerHTML='<b>'+tf+'</b><span class="'+(m.bias==='Alcista'?'pos':m.bias==='Bajista'?'neg':'')+'">'+(age>frames[tf]*2?'Retraso':m.bias)+'</span><span>'+number(m.rsi)+'</span><span class="'+tone(m.hist)+'">'+(m.hist>0?'Positivo':m.hist<0?'Negativo':'Neutral')+'</span>'
    }).catch(()=>{row.innerHTML='<b>'+tf+'</b><span>Sin datos</span>'})
  }
}
export function technical(data,tf,format){
  const b=data.candles.at(-1),m=summarize(data.candles)
  $('tfLabel').textContent=tf+' · en curso'
  $('ohlc').innerHTML=[['A',b.open],['Máx',b.high],['Mín',b.low],['C',b.close]].map(([k,x])=>'<span>'+k+' <b>'+format(x)+'</b></span>').join('')
  const px=n=>n===null?'—':format(n)
  const items=[['RSI 14',number(m.rsi)],['ATR 14',number(m.atr,b.close<5?5:2)],['ROC 12',number(m.roc,2)+' %'],['Estoc. %K',number(m.stoch)],['EMA 20',px(m.ema20)],['EMA 50',px(m.ema50)],['Mín. 24 velas',px(m.low)],['Máx. 24 velas',px(m.high)]]
  $('metrics').innerHTML=items.map(([k,v])=>'<div><span>'+k+'</span><strong>'+v+'</strong></div>').join('')
}
export function panel(d,fmt,pct,clock){
  const elem=$('pred')
  $('fastStats').textContent='Pronóstico de 1 h · esperando datos'
  if(!d){elem.innerHTML='<p>Esperando datos verificados.</p>';return}
  const {estimate:e,stats:s}=d
  $('fastStats').innerHTML='<span>1 h · Subida <b class="pos">'+(e?pct(e.p):'En pausa')+'</b></span><span>Aciertos <b>'+(s?pct(s.hits/s.count):'—')+'</b> ↓</span>'
  const valid=e&&s&&s.count>=50&&s.brier<.25&&s.hits/s.count>.5&&Math.abs(e.p-.5)>=.15
  let html='<div class="symbolLine">'+d.symbol+' · '+clock(d.closed*1000)+' – '+clock((d.closed+3600)*1000)+' Quito</div>'
  if(e){
    const delta=e.p-.5
    html+='<div class="split"><div><span>Subida</span><b class="pos">'+pct(e.p)+'</b></div><div><span>Sin subida</span><b class="neg">'+pct(1-e.p)+'</b></div></div>'+
    '<div class="scaleBar"><i style="width:'+e.p*100+'%"></i></div>'+
    '<div class="signal '+(valid?tone(delta):'warn')+'">'+(valid?(delta>0?'Sesgo alcista':'Sesgo bajista'):'Sin ventaja confirmada')+'</div>'+
    '<div class="priceRange"><span>P10<b>'+fmt(e.low)+'</b></span><span>Mediana<b>'+fmt(e.median)+'</b></span><span>P90<b>'+fmt(e.high)+'</b></span></div>'+
    '<p class="desc">'+e.up+' de 36 casos subieron ('+pct(e.raw)+'). La estimación ajustada reduce los extremos según los errores previos.</p>'
  }else html+='<p class="warn">Pronóstico en pausa. Faltan datos recientes o intervalos continuos.</p>'
  if(s)html+='<div class="evidence"><div><span>Aciertos históricos</span><b>'+pct(s.hits/s.count)+'</b></div><div><span>Cierres evaluados</span><b>'+s.hits+' de '+s.count+'</b></div><div><span>Error Brier · antes / ahora</span><b>'+number(s.rawBrier,3)+' / '+number(s.brier,3)+'</b></div></div><p class="desc">Menor error es mejor. Una estimación fija del 50 % da 0,250. Los empates cuentan como cierres sin subida.</p>'
  html+='<a href="#comparar" class="why">Ver explicación y contraste ↓</a>'
  elem.innerHTML=html
}
