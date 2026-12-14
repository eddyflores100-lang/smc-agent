import {indicators} from './indicators.mjs'
const $=id=>document.getElementById(id)
const el=$('chart'),c=el.getContext('2d')
let state=null,offset=0,count=0,hover=null,drag=null,step=8,kind='candles',showRef=true,showSMC=true
const dayPalette={ema20:'#b65a00',ema50:'#1767bd',ema200:'#af349d',sma:'#57677c',bands:'#5561ac'}
const night={ema20:'#ffb35a',ema50:'#55a3ff',ema200:'#ef83df',sma:'#9ab3c1',bands:'#748ffc'}
let palette=document.documentElement.dataset.style==='light'?dayPalette:night
const labels={ema20:'EMA 20',ema50:'EMA 50',ema200:'EMA 200',sma:'SMA 20',bands:'Bollinger 20 · 2σ'}
let options={ema20:true,ema50:true,osc:'rsi'},mode='cursor',pending=null,drawings=new Map(),geometry,calc,lastSeries
try{const saved=JSON.parse(localStorage.getItem('smc.layers'));if(saved&&typeof saved.osc==='string')options=saved}catch{}
function configure(){
  $('options').replaceChildren()
  for(const [key,title] of Object.entries(labels)){
    const l=document.createElement('label')
    l.innerHTML='<input type="checkbox" '+(options[key]?'checked':'')+'><i style="background:'+palette[key]+'"></i>'+title
    l.firstChild.onchange=e=>{options[key]=e.target.checked;persist()}
    $('options').append(l)
  }
  $('osc').value=options.osc
}
function persist(){
  try{localStorage.setItem('smc.layers',JSON.stringify(options))}catch{}
  draw()
}
configure()
$('indBtn').onclick=()=>$('indicators').showModal()
$('indClose').onclick=()=>$('indicators').close()
$('restore').onclick=()=>{options={ema20:true,ema50:true,osc:'rsi'};configure();persist()}
$('osc').onchange=()=>{options.osc=$('osc').value;persist()}
window.addEventListener('theme-update',()=>{palette=document.body.classList.contains('light')?dayPalette:night;configure();draw()})
const tools=['cursor','drawline','level','ruler']
function selectTool(t){
  mode=t;pending=null
  tools.forEach(k=>$(k).setAttribute('aria-pressed',String(k===t)))
  el.style.touchAction=t==='cursor'?'pan-y':'none'
  $('drawHint').textContent=t==='cursor'?'':t==='level'?'Marca el precio':'Marca dos puntos'
}
for(const t of tools)$(t).onclick=()=>selectTool(t)
selectTool('cursor')
$('undo').onclick=()=>{if(pending)pending=null;else drawings.get(geometry?.key)?.pop();draw()}
$('trash').onclick=()=>{drawings.delete(geometry?.key);pending=null;draw()}
$('saveChart').onclick=()=>{
  if(!state)return
  const out=document.createElement('canvas');out.width=el.width;out.height=el.height+85
  const ctx=out.getContext('2d');ctx.fillStyle=getComputedStyle(document.body).getPropertyValue('--panel');ctx.fillRect(0,0,out.width,out.height)
  ctx.fillStyle=getComputedStyle(document.body).getPropertyValue('--ink');ctx.font='bold 15px system-ui'
  ctx.fillText('AliceLabs SMC · '+state.data.symbol+' · '+state.tf,10,25)
  ctx.drawImage(el,0,39)
  ctx.font='12px system-ui';ctx.fillText('Yahoo Finance · '+new Date().toISOString().slice(0,16)+' UTC',10,out.height-15)
  const a=document.createElement('a');a.href=out.toDataURL();a.download=state.data.symbol+'-'+state.tf+'.png';a.click()
}
const date=timestamp=>new Date(timestamp*1000).toLocaleTimeString('es-EC',{timeZone:'America/Guayaquil',hour:'2-digit',minute:'2-digit',hour12:false})
const day=timestamp=>new Date(timestamp*1000).toLocaleDateString('es-EC',{timeZone:'America/Guayaquil',day:'2-digit',month:'short'})
const bound=(n,l,h)=>Math.min(h,Math.max(n,l))
function path(points,color,width=1,dash=[]){
  c.beginPath();c.setLineDash(dash);c.strokeStyle=color;c.lineWidth=width
  points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y))
  c.stroke();c.setLineDash([])
}
function text(t,x,y,color,align='left'){
  c.fillStyle=color;c.textAlign=align;c.textBaseline='middle';c.fillText(t,x,y)
}
function draw(){
  const w=el.clientWidth,h=el.clientHeight,scale=Math.min(3,devicePixelRatio||1)
  el.width=Math.round(w*scale);el.height=Math.round(h*scale);c.scale(scale,scale)
  $('tip').hidden=true
  if(!state||!w||!h)return
  const {data,comparison,tf,format}=state
  const all=data.candles
  const total=Math.min(all.length,count||Math.round(bound(w/8.6,29,115)))
  offset=bound(offset,0,all.length-total)
  const bars=all.slice(all.length-total-offset,all.length-offset)
  const last=bars.at(-1)
  const ref=showRef&&tf==='1h'?new Map(comparison?.line?.map(([t,v])=>[t,v])):new Map()
  const estimate=showSMC&&tf==='1h'&&!offset&&comparison?.live?comparison.estimate:null
  if(lastSeries!==all){lastSeries=all;calc=indicators(all)}
  const slice=a=>a.slice(all.length-total-offset,all.length-offset)
  const osc=calc[options.osc]?slice(calc[options.osc]):null
  const pad=osc?Math.max(70,Math.min(105,h*.21)):0
  const light=document.body.classList.contains('light')
  const up=light?'#007b63':'#59e6c2',down=light?'#c92c4a':'#ff7888'
  const axis=w<450?66:85,edge=w-axis,top=19,bottom=h-35-pad
  const key=data.symbol+tf
  const plots=Object.keys(labels).filter(k=>options[k])
  const lines=plots.flatMap(k=>k==='bands'?['upper','lower']:[k]).map(k=>[slice(calc[k]),palette[k]||palette.bands])
  $('overlayKeys').innerHTML=plots.map(k=>'<span style="--swatch:'+palette[k]+'">'+labels[k]+'</span>').join('')
  step=(edge-8)/(total+(estimate?3:0))
  const x=i=>6+(i+.5)*step
  const levels=bars.flatMap(b=>[b.high,b.low,ref.get(b.time)]).filter(Number.isFinite)
  for(const [row] of lines)levels.push(...row.filter(Number.isFinite))
  if(estimate)levels.push(estimate.median,comparison.price)
  const high=Math.max(...levels),low=Math.min(...levels)
  const span=high-low||high*.0005
  const y=v=>bottom-(v-low)/span*(bottom-top)
  c.font=(w<450?'11':'12')+'px system-ui'
  const accent=(offset?last.close>=bars[0].close:data.changePct>=0)?up:down
  for(let i=0;i<=4;i++){
    const v=low+span*i/4
    path([[0,y(v)],[edge,y(v)]],light?'#dae1ef':'#202d42',1,[3,4])
    if(Math.abs(y(last.close)-y(v))>20)text(format(v),w-4,y(v),light?'#475d73':'#95a7be','right')
  }
  const ticks=w<440?3:5
  for(let i=0;i<ticks;i++){
    const idx=Math.round(i*(total-1)/(ticks-1)),bar=bars[idx]
    const label=(tf==='4h'||(tf==='1h'&&total>58))?(w>=580?day(bar.time)+' · '+date(bar.time):day(bar.time)):date(bar.time)
    path([[x(idx),top],[x(idx),bottom]],light?'#e5ebf5':'#19253a')
    text(label,x(idx),h-11,light?'#475d73':'#95a7be',!i?'left':i===ticks-1?'right':'center')
  }
  if(kind==='area'){
    const points=bars.map((b,i)=>[x(i),y(b.close)])
    path(points,accent,2)
    c.lineTo(x(total-1),bottom+10);c.lineTo(x(0),bottom+10);c.closePath()
    const grad=c.createLinearGradient(0,top,0,bottom+10)
    grad.addColorStop(0,accent+'48');grad.addColorStop(1,accent+'00')
    c.fillStyle=grad;c.fill()
  }else bars.forEach((b,i)=>{
    const col=b.close>=b.open?(light?up:'#4bdfbb'):(light?down:'#ff7485')
    path([[x(i),y(b.high)],[x(i),y(b.low)]],col,1.25)
    c.fillStyle=col;c.fillRect(x(i)-step*.32,Math.min(y(b.open),y(b.close)),step*.64,Math.max(1.5,Math.abs(y(b.open)-y(b.close))))
  })
  for(let i=1;i<total;i++){
    const a=ref.get(bars[i-1].time),b=ref.get(bars[i].time)
    if(Number.isFinite(a)&&Number.isFinite(b))path([[x(i-1),y(a)],[x(i),y(b)]],light?'#7443c2':'#b49aff',1.8)
  }
  for(const [row,color] of lines){
    const points=row.map((v,i)=>Number.isFinite(v)?[x(i),y(v)]:null).filter(Boolean)
    if(points.length>1)path(points,color,1.35)
  }
  if(osc){
    const a=bottom+24,b=h-30
    const series=osc.filter(Number.isFinite)
    const fixed=['rsi','stoch'].includes(options.osc)
    const min=fixed?0:Math.min(...series,0),max=fixed?100:Math.max(...series,0)
    const y2=v=>b-(v-min)/(max-min||1)*(b-a)
    path([[0,a-8],[w,a-8]],light?'#cbd4e6':'#2c384b')
    if(fixed)for(const level of [30,70]){
      path([[0,y2(level)],[edge,y2(level)]],'#8594b080',1,[3,4])
      text(level,w-5,y2(level),light?'#455375':'#8093ae','right')
    }
    if(['volume','hist'].includes(options.osc)){
      osc.forEach((v,i)=>{
        if(!Number.isFinite(v))return
        c.fillStyle=(options.osc==='hist'?v>=0:bars[i].close>=bars[i].open)?'#38c9a7aa':'#f57389aa'
        c.fillRect(x(i)-step*.33,y2(0),step*.66,y2(v)-y2(0))
      })
    }else path(osc.map((v,i)=>Number.isFinite(v)?[x(i),y2(v)]:null).filter(Boolean),light?'#6551ba':'#b39aff',1.6)
    const label={rsi:'RSI 14',hist:'MACD',atr:'ATR 14',stoch:'%K 14',volume:'Vol.'}[options.osc]
    const end=series.at(-1)
    text(label+'  '+(max===min||!Number.isFinite(end)?'Sin datos':end.toLocaleString('es-EC',{maximumFractionDigits:Math.abs(end)<.1?6:2})),4,a+4,light?'#404c67':'#c4cee4')
  }
  geometry={key,bars,top,bottom,edge,toPrice:py=>low+(bottom-py)*span/(bottom-top)}
  function visible(p){
    const index=bars.findIndex(b=>b.time===p.t)
    return index<0?null:[x(index),y(p.v)]
  }
  c.save();c.beginPath();c.rect(0,0,edge,bottom+12);c.clip()
  for(const item of drawings.get(key)||[]){
    const a=visible(item.a),b=item.b&&visible(item.b)
    if(item.type==='level'){
      const py=y(item.a.v)
      path([[0,py],[edge,py]],'#f3ae43',1.4,[6,3]);text(format(item.a.v),5,py-9,light?'#915401':'#efab42')
    }else if(a&&b){
      path([a,b],'#4da7ff',2)
      if(item.type==='ruler')text(((item.b.v/item.a.v-1)*100).toFixed(2)+' %',bound((a[0]+b[0])/2,35,edge-35),Math.min(a[1],b[1])-10,'#4699ff','center')
    }
  }
  if(pending&&visible(pending)){
    c.beginPath();c.arc(...visible(pending),5,0,Math.PI*2);c.fillStyle='#4da7ff';c.fill()
  }
  c.restore()
  if(estimate){
    const xx=edge-7,yy=y(estimate.median)
    path([[x(total-2),y(comparison.price)],[xx,yy]],up,2,[4,3])
    c.beginPath();c.arc(xx,yy,4,0,2*Math.PI);c.fillStyle=up;c.fill()
  }
  path([[0,y(last.close)],[edge,y(last.close)]],accent+'a0',1,[4,4])
  c.fillStyle=accent;c.beginPath();c.roundRect(edge+1,y(last.close)-11,axis-1,22,4);c.fill()
  text(format(last.close),edge+axis/2,y(last.close),light?'#fff':'#071b20','center')
  if(hover!==null){
    const idx=bound(Math.floor((hover-6)/step),0,total-1),b=bars[idx]
    path([[x(idx),top],[x(idx),bottom]],light?'#5d6d8b':'#d2e4f5',1,[3,4])
    path([[0,y(b.close)],[edge,y(b.close)]],light?'#5d6d8b':'#d2e4f5',1,[3,4])
    $('tip').textContent=day(b.time)+' '+date(b.time)+' · Apertura '+format(b.open)+' · Máx. '+format(b.high)+' · Mín. '+format(b.low)+' · Cierre '+format(b.close)
    $('tip').style.top=y(b.close)<h/2?'auto':'4px'
    $('tip').style.bottom=y(b.close)<h/2?'35px':'auto'
    $('tip').hidden=false
  }
}
function move(n){offset+=n;hover=null;draw()}
function zoom(amount){count=bound(Math.round((count||bound(el.clientWidth/8.6,29,115))*amount),14,180);draw()}
$('minus').onclick=()=>zoom(1.3)
$('plus').onclick=()=>zoom(.75)
$('reset').onclick=()=>{offset=count=0;hover=null;draw()}
for(const name of ['area','candles'])$(name).onclick=()=>{
  kind=name
  for(const m of ['area','candles'])$(m).setAttribute('aria-pressed',m===kind)
  draw()
}
$('trend').onclick=()=>{$('trend').setAttribute('aria-pressed',showRef=!showRef);draw()}
$('projection').onclick=()=>{$('projection').setAttribute('aria-pressed',showSMC=!showSMC);draw()}
$('expand').onclick=()=>{document.body.classList.toggle('wide');draw()}
document.addEventListener('keydown',e=>{if(e.key==='Escape')document.body.classList.remove('wide')})
el.onpointerdown=e=>{
  if(mode!=='cursor'&&state&&geometry){
    const rect=el.getBoundingClientRect(),px=e.clientX-rect.left,py=e.clientY-rect.top
    const g=geometry
    if(px>g.edge||py>g.bottom+8)return
    const p={v:g.toPrice(py),t:g.bars[bound(Math.floor((px-6)/step),0,g.bars.length-1)].time}
    if(mode!=='level'&&!pending){pending=p;$('drawHint').textContent='Segundo punto'}
    else{
      const list=drawings.get(g.key)||[]
      list.push({a:pending||p,b:p,type:mode})
      drawings.set(g.key,list.slice(-60));selectTool('cursor')
    }
    hover=null;draw();return
  }
  drag={x:e.clientX,offset};el.setPointerCapture(e.pointerId)
  hover=e.clientX-el.getBoundingClientRect().left;draw()
}
el.onpointermove=e=>{
  if(mode!=='cursor')return
  if(drag&&Math.abs(e.clientX-drag.x)>6){offset=drag.offset+Math.round((e.clientX-drag.x)/step);hover=null}
  else hover=e.clientX-el.getBoundingClientRect().left
  draw()
}
el.onpointerup=()=>drag=null
el.onpointercancel=el.onpointerleave=()=>{drag=null;hover=null;draw()}
el.onkeydown=e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();move(e.key==='ArrowLeft'?4:-4)}}
new ResizeObserver(draw).observe(el)
export function renderChart(s){
  if(!s||state?.tf!==s.tf||state?.data.symbol!==s.data.symbol){offset=count=0;hover=null;pending=null;selectTool("cursor")}
  state=s
  const enabled=s?.tf==='1h'
  $('trend').hidden=$('projection').hidden=!enabled
  $('trend').disabled=!s?.comparison?.line
  $('projection').disabled=!s?.comparison?.estimate
  draw()
}